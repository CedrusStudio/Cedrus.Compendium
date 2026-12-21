/**
 * The deterministic combat loop — the heart of Combat Lab. Given two snapshots,
 * a seed and per-combatant policies, it plays out a full fight and returns a
 * serializable `CombatLog`. Same inputs → identical log, always.
 *
 * Currently 1v1 (the doc's primary case, e.g. Knight vs Orc); the structure
 * generalizes to Nv N by extending target selection.
 *
 * DEATH MODEL (Etap 1, documented default — confirm against rulebook):
 *   - A combatant at hp ≤ 0 is "downed".
 *   - Downed dies immediately if hp ≤ -lethalHealth, or if `lethalRounds` ≤ 0,
 *     otherwise it bleeds out after `lethalRounds` rounds spent downed.
 *   - A downed combatant cannot act.
 */

import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { CombatLog, CombatEndReason } from "@/domain/combat-lab/engine/CombatLog";
import { CombatLogBuilder } from "@/domain/combat-lab/engine/CombatLog";
import type { CombatState, CombatantRuntime } from "@/domain/combat-lab/engine/CombatState";
import { createRuntime, canAct, isStaggered, activeBuffProfiles, modeApplies, tickForbiddenActions, tickForbiddenTags } from "@/domain/combat-lab/engine/CombatState";
import { createRng } from "@/domain/combat-lab/rng/Rng";
import { orderDuel } from "./initiative";
import { duelParticipants } from "./participants";
import { resolveAttack } from "@/domain/combat-lab/engine/resolveAttack";
import { resolveRangedAttack, rangedCategory, DISTANCE_ST } from "@/domain/combat-lab/engine/resolveRangedAttack";
import { defenseForHit } from "./buffs";
import { dealDamage, reduceDamage, bypassesBarrier, applyDamageMultipliers } from "@/domain/combat-lab/engine/damage";
import { applyEffects } from "@/domain/combat-lab/engine/applyEffect";
import { beginRoundModes, turnModeEffects } from "./roundModes";
import { availableProactiveManeuvers, availableReactiveManeuvers, availableSpells, isActionForbidden, tickSpellCooldowns, recordAction, endTurnLedger, type Action } from "@/domain/combat-lab/engine/actionEconomy";
import { basicAttackPolicy, greedyDamagePolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { rollDamageSpec } from "@/domain/combat-lab/engine/rollOffense";

export type CombatOptions =
{
  seed: number;
  policyA?: ActionPolicy;
  policyB?: ActionPolicy;
  /** Hard cap on rounds; reaching it ends the fight as "timeout". Default 100. */
  maxRounds?: number;
  /** Safety cap on actions per turn (defensive; profiles usually cap first). */
  maxActionsPerTurn?: number;
  /** Shooting-distance ST for ranged attacks (rulebook table). Default: Normalny (5). */
  distanceST?: number;
};

export function runCombat(
  snapshotA: CombatantSnapshot,
  snapshotB: CombatantSnapshot,
  options: CombatOptions,
): CombatLog
{
  const maxRounds = options.maxRounds ?? 100;
  const maxActionsPerTurn = options.maxActionsPerTurn ?? 12;
  const distanceST = options.distanceST ?? DISTANCE_ST.normalny;
  const rng = createRng(options.seed);
  const random = rng.next;
  const log = new CombatLogBuilder(options.seed);

  const { a, b } = duelParticipants(snapshotA, snapshotB);
  const runtimeA = createRuntime(a);
  const runtimeB = createRuntime(b);
  const policies = new Map<string, ActionPolicy>([
    [runtimeA.snapshot.id, options.policyA ?? greedyDamagePolicy],
    [runtimeB.snapshot.id, options.policyB ?? basicAttackPolicy],
  ]);

  const state: CombatState = { combatants: [runtimeA, runtimeB], round: 0 };

  log.push({
    kind: "combatStart",
    seed: options.seed,
    combatants: state.combatants.map(c => ({ id: c.snapshot.id, name: c.snapshot.name, maxHp: c.snapshot.maxHp })),
  });

  const order = orderDuel(runtimeA, runtimeB, rng, log);

  let endReason: CombatEndReason = "timeout";

  outer: for (let round = 1; round <= maxRounds; round++)
  {
    state.round = round;
    log.push({ kind: "roundStart", round });
    beginRoundModes(runtimeA, runtimeB, policies, { random, log });

    for (const actor of order)
    {
      if (!actor.alive) continue;

      log.push({ kind: "turnStart", round, actorId: actor.snapshot.id });

      tickStatuses(actor, random, log);
      checkLethalHealth(actor, log);
      checkDownedRounds(actor, log);
      tickControls(actor);
      tickBuffs(actor);
      tickMultipliers(actor);
      tickSpellCooldowns(actor);
      tickForbiddenTags(actor);
      tickForbiddenActions(actor);
      if (actor.critSuppressedRemaining > 0) actor.critSuppressedRemaining -= 1;
      applyDownedProgress(actor);

      // Turn-triggered effects retain the wearer's turn and elimination checkpoints.
      const opponent = firstLivingOpponent(state, actor);
      if (opponent && actor.alive) autoCastModes(actor, opponent, random, log);

      if (canAct(actor))
      {
        if (opponent?.alive)
        {
          takeTurn(actor, opponent, policies, random, log, maxActionsPerTurn, distanceST);
        }
      }
      else if (actor.alive)
      {
        log.push({ kind: "pass", actorId: actor.snapshot.id, reason: actor.currentHp <= 0 ? "downed" : "controlled" });
      }

      endTurnLedger(actor);
      log.push({ kind: "turnEnd", round, actorId: actor.snapshot.id });

      const living = state.combatants.filter(c => c.alive);
      if (living.length <= 1)
      {
        endReason = living.length === 1 ? "knockout" : "draw";
        break outer;
      }
    }
  }

  const { winnerId, reason } = decideOutcome(state, endReason);
  return log.finish(reason, winnerId, state.round);
}

function firstLivingOpponent(state: CombatState, self: CombatantRuntime): CombatantRuntime | undefined
{
  return state.combatants.find(c => c.alive && c.snapshot.id !== self.snapshot.id);
}

function takeTurn(
  actor: CombatantRuntime,
  opponent: CombatantRuntime,
  policies: Map<string, ActionPolicy>,
  random: () => number,
  log: CombatLogBuilder,
  maxActionsPerTurn: number,
  distanceST: number,
): void
{
  const policy = policies.get(actor.snapshot.id)!;

  // Phase 1 — proactive maneuvers FIRST (a maneuver may buff / add damage before
  // the attack). The policy is offered the available maneuvers plus a "pass" so
  // it can decline; instant maneuvers are held back for reactions.
  for (let i = 0; i < maxActionsPerTurn; i++)
  {
    const maneuvers = availableProactiveManeuvers(actor);
    if (maneuvers.length === 0) break;

    const action = policy.chooseAction(actor, opponent, [{ kind: "pass" }, ...maneuvers]);
    if (action.kind !== "maneuver") break;

    log.push({
      kind: "maneuver",
      actorId: actor.snapshot.id,
      targetId: opponent.snapshot.id,
      maneuverId: action.maneuver.id,
      maneuverName: action.maneuver.name,
    });
    applyEffects(action.maneuver.effects, actor, opponent, { random, log });
    recordAction(actor, action);
    checkLethalHealthForBoth(actor, opponent, log);
    checkDownedRounds(opponent, log);
    if (!canAct(actor) || !opponent.alive) return;
  }

  // Phase 2 — the attack (independent action), once per turn, AFTER maneuvers.
  // A castable spell may be used INSTEAD of the attack (occupies the same action);
  // the policy chooses between the basic attack and any affordable spell.
  if (!actor.attackedThisTurn)
  {
    // Atak nie jest wpisem z biblioteki i nie ma tagów, więc `isTagForbidden`
    // go nie dosięga — stąd osobny `forbidAction` (Pełna Defensywna).
    const attackForbidden = isActionForbidden(actor, "attack");
    const spells = availableSpells(actor);
    const attack: AttackAction = actor.snapshot.attackKind === "melee" ? { kind: "attack" } : { kind: "ranged" };
    const options: AttackAction[] = attackForbidden ? spells : [attack, ...spells];

    if (options.length === 0)
    {
      // Bez tej gałęzi tura znikałaby z logu bez śladu: `pass` logował się
      // dotąd wyłącznie przy `!canAct`, a tu aktor jest w pełni przytomny.
      log.push({ kind: "pass", actorId: actor.snapshot.id, reason: "attackForbidden" });
    }
    else
    {
      const fallback = options[0]!;
      const pick = options.length > 1 ? policy.chooseAction(actor, opponent, options) : fallback;
      const chosen = pick.kind === "spell" || pick.kind === "attack" || pick.kind === "ranged" ? pick : fallback;

      // The defender's reaction resolves before any attack roll or action cost.
      reactToAttack(opponent, actor, policies, random, log);
      if (!canAct(actor) || !opponent.alive) return;
      if (chosen.kind === "spell" && actor.resources.essence < chosen.spell.costEssence) return;

      executeAttack(actor, opponent, chosen, random, log, distanceST);
      recordAction(actor, chosen);
      checkLethalHealthForBoth(actor, opponent, log);
      checkDownedRounds(opponent, log);
      if (!canAct(actor) || !opponent.alive) return;
    }
  }
}

type AttackAction = Extract<Action, { kind: "attack" | "ranged" | "spell" }>;

function executeAttack(
  actor: CombatantRuntime,
  opponent: CombatantRuntime,
  action: AttackAction,
  random: () => number,
  log: CombatLogBuilder,
  distanceST: number,
): void
{
  const suppressCrit = actor.critSuppressedRemaining > 0 || actor.activeBuffs.some(b => (b.modeSlot || b.roundEnd) && b.suppressCrit && modeApplies(actor, b));
  if (action.kind === "attack")
  {
    const result = resolveAttack(actor.snapshot, opponent.snapshot, random, {
      attackerStaggered: isStaggered(actor),
      defenderStaggered: isStaggered(opponent),
      attackerBuffs: activeBuffProfiles(actor, "melee"),
      defenderBuffs: activeBuffProfiles(opponent),
      defenseSpent: opponent.defenseSpent,
      rollMods: actor.rollMods,
      suppressCrit,
    });
    actor.rollMods = []; // consumed by this attack
    const dealt = applyDamageMultipliers(result.dealt, attackMultipliers(actor, opponent));
    actor.lastAttack = { critical: result.critical, dealt };
    const remainingHp = dealDamage(opponent, dealt);
    log.push({
      kind: "attack",
      ...(result.weaponFocus && { weaponFocus: result.weaponFocus }),
      actorId: actor.snapshot.id,
      targetId: opponent.snapshot.id,
      raw: result.raw,
      reduced: result.raw - dealt,
      dealt,
      critical: result.critical,
      remainingHp,
      resistance: result.breakdown.resistance,
      reduction: result.breakdown.reduction,
      immunityDice: result.breakdown.immunityDice,
    });
  }
  else if (action.kind === "ranged")
  {
    const kind = actor.snapshot.attackKind === "rangedMagic" ? "rangedMagic" : "rangedPhysical";
    const result = resolveRangedAttack(actor.snapshot, opponent.snapshot, random, {
      distanceST,
      category: rangedCategory(kind),
      defenderStaggered: isStaggered(opponent),
      attackerStaggered: isStaggered(actor),
      attackerBuffs: activeBuffProfiles(actor, kind),
      defenderBuffs: activeBuffProfiles(opponent),
      defenseSpent: opponent.defenseSpent,
      rollMods: actor.rollMods,
      suppressCrit,
    });
    actor.rollMods = []; // consumed by this attack
    const dealt = result.hit ? applyDamageMultipliers(result.dealt, attackMultipliers(actor, opponent)) : 0;
    actor.lastAttack = { critical: result.critical, dealt };
    const remainingHp = result.hit ? dealDamage(opponent, dealt) : opponent.currentHp;
    log.push({
      kind: "rangedAttack",
      ...(result.weaponFocus && { weaponFocus: result.weaponFocus }),
      actorId: actor.snapshot.id,
      targetId: opponent.snapshot.id,
      hit: result.hit,
      attackRoll: result.attackRoll,
      st: result.st,
      raw: result.raw,
      reduced: result.hit ? result.raw - dealt : result.reduced,
      dealt,
      critical: result.critical,
      remainingHp,
    });
  }
  else if (action.kind === "spell")
  {
    const result = resolveRangedAttack(actor.snapshot, opponent.snapshot, random, {
      distanceST,
      category: rangedCategory("rangedMagic"),
      defenderStaggered: isStaggered(opponent),
      attackerStaggered: isStaggered(actor),
      attackerBuffs: activeBuffProfiles(actor, "rangedMagic"),
      defenderBuffs: activeBuffProfiles(opponent),
      defenseSpent: opponent.defenseSpent,
      rollMods: actor.rollMods,
      offenseOverride: action.spell.offense,
      suppressCrit,
    });
    actor.rollMods = []; // consumed by this cast
    const dealt = result.hit ? applyDamageMultipliers(result.dealt, attackMultipliers(actor, opponent)) : 0;
    actor.lastAttack = { critical: result.critical, dealt };
    const remainingHp = result.hit ? dealDamage(opponent, dealt) : opponent.currentHp;
    // Essence is deducted in recordAction (called right after); report the value it will hold.
    const remainingEssence = actor.resources.essence - action.spell.costEssence;
    log.push({
      kind: "spellCast",
      actorId: actor.snapshot.id,
      targetId: opponent.snapshot.id,
      spellId: action.spell.id,
      spellName: action.spell.name,
      hit: result.hit,
      attackRoll: result.attackRoll,
      st: result.st,
      raw: result.raw,
      reduced: result.hit ? result.raw - dealt : result.reduced,
      dealt,
      critical: result.critical,
      remainingHp,
      costEssence: action.spell.costEssence,
      remainingEssence,
    });
  }
}

/**
 * Reaction hook: when `defender` is attacked by `attacker`, the defender's
 * policy may spend ONE reactive (instant) maneuver in response, resolved before
 * the attack's damage. A defensive self-buff thus lowers the incoming hit; an
 * offensive reaction damages/debuffs the attacker. Cooldown / once-per-turn are
 * respected via `canUseCastable`; reactions don't recurse (effects never
 * trigger further attacks).
 */
function reactToAttack(
  defender: CombatantRuntime,
  attacker: CombatantRuntime,
  policies: Map<string, ActionPolicy>,
  random: () => number,
  log: CombatLogBuilder,
): void
{
  const reactive = availableReactiveManeuvers(defender);
  if (reactive.length === 0) return;

  const policy = policies.get(defender.snapshot.id)!;
  const choice = policy.chooseAction(defender, attacker, [{ kind: "pass" }, ...reactive]);
  if (choice.kind !== "maneuver") return;

  log.push({
    kind: "reaction",
    actorId: defender.snapshot.id,
    targetId: attacker.snapshot.id,
    maneuverId: choice.maneuver.id,
    maneuverName: choice.maneuver.name,
  });
  applyEffects(choice.maneuver.effects, defender, attacker, { random, log });
  recordAction(defender, choice);
  checkLethalHealthForBoth(attacker, defender, log);
}

function tickStatuses(
  runtime: CombatantRuntime,
  random: () => number,
  log: CombatLogBuilder,
): void
{
  const survivors: typeof runtime.statuses = [];

  for (const status of runtime.statuses)
  {
    if (status.tick)
    {
      const perStack = rollDamageSpec(status.tick.damage, random);
      const amount = perStack * status.stacks;
      const defense = defenseForHit(runtime.snapshot, activeBuffProfiles(runtime), isStaggered(runtime));
      const dealt = reduceDamage(amount, defense, status.tick.damageType, runtime.defenseSpent);
      const remainingHp = dealDamage(runtime, dealt, bypassesBarrier(status.tick.damageType));
      log.push({ kind: "statusTick", targetId: runtime.snapshot.id, status: status.status, amount, remainingHp });
    }

    status.remaining -= 1;
    if (status.remaining > 0)
    {
      survivors.push(status);
    }
    else
    {
      log.push({ kind: "statusExpired", targetId: runtime.snapshot.id, status: status.status });
    }
  }

  runtime.statuses = survivors;
}

function tickControls(runtime: CombatantRuntime): void
{
  runtime.controls = runtime.controls
    .map(c => ({ ...c, remaining: c.remaining - 1 }))
    .filter(c => c.remaining > 0);
}

function tickBuffs(runtime: CombatantRuntime): void
{
  runtime.activeBuffs = runtime.activeBuffs.filter(buff => buff.modeSlot || buff.roundEnd || --buff.remaining > 0);
}

function tickMultipliers(runtime: CombatantRuntime): void
{
  runtime.activeMultipliers = runtime.activeMultipliers
    .map(m => ({ ...m, remaining: m.remaining - 1 }))
    .filter(m => m.remaining > 0);
}

function autoCastModes(actor: CombatantRuntime, opponent: CombatantRuntime, random: () => number, log: CombatLogBuilder): void
{
  for (const active of [isStaggered(actor) ? undefined : actor.activeStance, actor.activeState])
  {
    const effects = turnModeEffects(active);
    if (effects.length === 0) continue;

    applyEffects(effects, actor, opponent, { random, log });
    checkLethalHealthForBoth(actor, opponent, log);
    if (!actor.alive || !opponent.alive) return;
  }
}

/**
 * The damage multipliers that apply to an attack from `actor` to `opponent`:
 * the actor's `damageDealt` scalers followed by the opponent's `damageTaken`
 * scalers. Applied to the post-reduction amount (see `applyDamageMultipliers`).
 */
function attackMultipliers(actor: CombatantRuntime, opponent: CombatantRuntime): { factor: number; rounding: "up" | "down" | "nearest" }[]
{
  return [
    ...actor.activeMultipliers.filter(m => m.target === "damageDealt"),
    ...opponent.activeMultipliers.filter(m => m.target === "damageTaken"),
  ];
}

function applyDownedProgress(runtime: CombatantRuntime): void
{
  if (runtime.alive && runtime.currentHp <= 0)
  {
    runtime.roundsDowned += 1;
  }
}

function checkLethalHealthForBoth(actor: CombatantRuntime, opponent: CombatantRuntime, log: CombatLogBuilder): void
{
  checkLethalHealth(actor, log);
  checkLethalHealth(opponent, log);
}

function checkLethalHealth(runtime: CombatantRuntime, log: CombatLogBuilder): void
{
  if (!runtime.alive || runtime.currentHp > 0) return;

  const { lethalHealth, lethalRounds } = runtime.snapshot;
  const lethalHp = lethalRounds <= 0 ? 0 : -Math.max(0, lethalHealth);
  if (runtime.currentHp > lethalHp) return;

  runtime.alive = false;
  log.recordElimination(runtime.snapshot.id, lethalHp);
}

// Keep the downed timer at the turn-start and active-action checkpoints.
// Applying an unrelated effect between those checkpoints cannot expire it.
function checkDownedRounds(runtime: CombatantRuntime, log: CombatLogBuilder): void
{
  if (!runtime.alive || runtime.currentHp > 0 || runtime.roundsDowned < runtime.snapshot.lethalRounds) return;

  runtime.alive = false;
  log.recordElimination(runtime.snapshot.id);
}

function decideOutcome(state: CombatState, fallbackReason: CombatEndReason): { winnerId: string | null; reason: CombatEndReason }
{
  const living = state.combatants.filter(c => c.alive);

  if (living.length === 1) return { winnerId: living[0]!.snapshot.id, reason: "knockout" };
  if (living.length === 0) return { winnerId: null, reason: "draw" };

  // Timeout: winner is whoever has the higher remaining hp (null on a tie).
  const [a, b] = state.combatants;
  if (a!.currentHp === b!.currentHp) return { winnerId: null, reason: fallbackReason };
  return { winnerId: a!.currentHp > b!.currentHp ? a!.snapshot.id : b!.snapshot.id, reason: fallbackReason };
}
