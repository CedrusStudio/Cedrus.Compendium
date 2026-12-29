/**
 * The deterministic combat loop — the heart of Combat Lab. Given two snapshots,
 * a seed and per-combatant policies, it plays out a full fight and returns a
 * serializable `CombatLog`. Same inputs → identical log, always.
 *
 * Currently 1v1 (the doc's primary case, e.g. Knight vs Orc); the structure
 * generalizes to Nv N by extending target selection.
 *
 * Determination counts the actor's own turns finished at nonpositive health.
 * Crossing the inclusive survival range stops the combatant immediately.
 */

import { resolveDeflection, resolveDuelContest } from "./duelContests";
import { isPhysicalTrickContest } from "./duelContestRules";
import { applyBleedingStrike, beginCunningTurn, expireFalseFeint, finishCunningTurn } from "./warriorTricks";
import { selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { CombatLog, CombatEndReason } from "@/domain/combat-lab/engine/CombatLog";
import { CombatLogBuilder } from "@/domain/combat-lab/engine/CombatLog";
import type { CombatState, CombatantRuntime } from "@/domain/combat-lab/engine/CombatState";
import { createRuntime, canAct, isStaggered, activeBuffProfiles, rollModifiersAfterSpell, suppressCriticals, tickForbiddenActions, tickForbiddenTags } from "@/domain/combat-lab/engine/CombatState";
import { createRng } from "@/domain/combat-lab/rng/Rng";
import { orderDuel, orderByInitiative, standUp } from "./initiative";
import { duelParticipants } from "./participants";
import { resolveAttack } from "@/domain/combat-lab/engine/resolveAttack";
import { resolveRangedAttack, rangedCategory, DISTANCE_ST } from "@/domain/combat-lab/engine/resolveRangedAttack";
import { defenseForHit, effectiveOffense } from "./buffs";
import { eliminationThreshold } from "@/domain/characters/combat/FightingAbility";
import { barrierAtImpact, defenseTrace, modeDefenseTrace } from "./defenseTrace";
import { applyRestoredReaction, attackDefenseProfiles, expireTemporaryBarrier } from "./restoredReactions";
import { modeDamageContributions } from "./modeProvenance";
import { dealDamage, resolveDamageReduction, bypassesBarrier, applyDamageMultipliers } from "@/domain/combat-lab/engine/damage";
import { applyEffects } from "@/domain/combat-lab/engine/applyEffect";
import { applyBansheeCry, applyFoulBreath, bestiarySaveDamageType, expectedBestiarySaveDamage } from "./bestiarySaves";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { declareKick, resolveBlowAdditions } from "./warriorBlow";
import { tickRelentlessBlows } from "./warriorContests";
import { declareAttributeBlow, type AttributeAddition } from "./attributeBlows";
import { isBestiaryRule } from "./bestiaryRules";
import { isProfileRule } from "./profileRules";
import { isAdvancedShot } from "./advancedShots";
import {
  assassinAttackModifiers, convertAssassinDie, isAssassinAttack, selectSixthSenseDie, SIXTH_SENSE_IMMUNITY,
  type SixthSenseDie,
} from "./assassinDice";
import { advanceElusiveness } from "./elusiveness";
import { declareAdrenaline, finishAdrenalineTurn, resolveBestiaryAttackBonus } from "./bestiaryTraits";
import { declareWingSpread } from "./wingSpread";
import { isWarriorShot } from "./warriorShots";
import type { ShotManeuver } from "./resolveRangedAttack";
import { resolveShieldAttackKnockdown } from "./shieldAttack";
import { isUnarmedAttack } from "./unarmed";
import { knightWeapon } from "./warriorTactics";
import { activeShotReflex, declareDefense, declareTailTuck, finishStrike, prepareStrike } from "./warriorRuntime";
import { canApplyClawRoll, clawsDice, usesClaws } from "./graspingClaws";
import { applyModeEffects, beginRoundModes, enterSecondaryStance, flashStances, turnModeEffects } from "./roundModes";
import { applyDissonance, resolveDissonance } from "./dissonance";
import { finishStanceTurn, flashChanges, projectedStance } from "./stanceManeuvers";
import { activeModeGrade, activeStances, syncStanceSuspension } from "./modeLifecycle";
import { beginOpponentPerkTurn, consumeSteelResistance, endOpponentPerkTurn, riposteAgainst } from "./opponentMemory";
import { beforeAttackManeuver, availableProactiveManeuvers, availableReactiveManeuvers, reactionDefenseApplies, isReactiveManeuver, availableSpells, isActionForbidden, isTagForbidden, availableAttack, recordAction, endRoundLedger, type Action, type ReactionWindow } from "@/domain/combat-lab/engine/actionEconomy";
import { basicAttackPolicy, greedyDamagePolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { rollDamageSpec } from "@/domain/combat-lab/engine/rollOffense";
import { canAntiCleave, dealWeaponHit } from "./bestiaryDamage";
import { applyGloveGuard, prepareGatherStrength, tickGatherStrength } from "./bestiaryRounds";

import { declaredThreat, type Declaration } from "./ai/declaredThreat";
import { explainBlockedReaction, policyForFight, skipUnavailableManeuver } from "./ai/decisionTrace";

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
  /** Frozen duel-6 through duel-8 fights did not grant a die against an incapacitated target. */
  legacyDuel?: boolean;
  /** Frozen duel-6 through duel-9 fights kept some pending bonuses after a counter staggered the attacker. */
  legacyManeuverInterruptions?: boolean;
  /** Frozen duel-6 through duel-11 fights use the original mode and opponent-perk behavior. */
  legacyW13?: boolean;
  /** Freeze pre-duel-13 sequence semantics and omit decision events. */
  legacyW14?: boolean;
  /** Keep duel-13 and earlier profile dice and action restrictions on replay. */
  legacyW16?: boolean;
  /** Keep duel-14 and earlier martial threat estimates and spell consumption of roll modifiers. */
  legacyS1?: boolean;
  /** Through duel-16 an attack ban missed maneuvers that only lowered an opponent's stats. */
  legacyTargetPenalties?: boolean;
  /** Through duel-20, ties used card initiative and Wing Spread penalized fresh rolls. */
  legacyInitiative?: boolean;
  /** Through duel-20, some reactions required their defense layer on the triggering hit. */
  legacyReactionWindows?: boolean;
  /** Through duel-21, the value policy estimated Aegis from the default offense. */
  legacySpellEstimate?: boolean;
  /** Through duel-22, only one exact pair from the same weapon rolled another die. */
  legacyFollowUpStrike?: boolean;
};

type TurnRules = { distanceST: number; legacyDuel: boolean; legacyManeuverInterruptions: boolean; legacyInitiative: boolean; legacyReactionWindows: boolean; legacySpellEstimate: boolean; legacyFollowUpStrike: boolean };

export function runCombat(
  snapshotA: CombatantSnapshot,
  snapshotB: CombatantSnapshot,
  options: CombatOptions,
): CombatLog
{
  const maxRounds = options.maxRounds ?? 100;
  const maxActionsPerTurn = options.maxActionsPerTurn ?? 12;
  const rules = {
    distanceST: options.distanceST ?? DISTANCE_ST.normalny,
    legacyInitiative: !!options.legacyInitiative,
    legacyReactionWindows: !!options.legacyReactionWindows,
    legacySpellEstimate: !!options.legacySpellEstimate,
    legacyFollowUpStrike: !!options.legacyFollowUpStrike,
    legacyDuel: !!options.legacyDuel,
    legacyManeuverInterruptions: !!options.legacyDuel || !!options.legacyManeuverInterruptions,
  };
  const rng = createRng(options.seed);
  const random = rng.next;
  const log = new CombatLogBuilder(options.seed);

  const { a, b } = duelParticipants(snapshotA, snapshotB);
  // Direct study callers can request a pre-W11 ruleset without going through reproduceFight.
  const legacyModes = rules.legacyManeuverInterruptions || !!options.legacyW13;
  const legacyStrategy = legacyModes || !!options.legacyW14;
  const legacyW16 = legacyStrategy || !!options.legacyW16;
  const runtimeA = createRuntime(a, legacyModes, legacyW16, options.legacyS1, options.legacyTargetPenalties);
  const runtimeB = createRuntime(b, legacyModes, legacyW16, options.legacyS1, options.legacyTargetPenalties);
  const policies = new Map<string, ActionPolicy>([
    [runtimeA.snapshot.id, policyForFight(options.policyA ?? greedyDamagePolicy, log, legacyStrategy)],
    [runtimeB.snapshot.id, policyForFight(options.policyB ?? basicAttackPolicy, log, legacyStrategy)],
  ]);

  const state: CombatState = { combatants: [runtimeA, runtimeB], round: 0 };

  log.push({
    kind: "combatStart",
    seed: options.seed,
    combatants: state.combatants.map(c => ({ id: c.snapshot.id, name: c.snapshot.name, maxHp: c.snapshot.maxHp })),
  });

  let order = orderDuel(runtimeA, runtimeB, rng, log, rules.legacyInitiative);
  let reorder = false;

  let endReason: CombatEndReason = "timeout";

  outer: for (let round = 1; round <= maxRounds; round++)
  {
    state.round = round;
    log.push({ kind: "roundStart", round });
    if (reorder)
    {
      order = orderByInitiative(runtimeA, runtimeB, rng, log, rules.legacyInitiative);
      reorder = false;
    }
    if (round > 1)
      for (const actor of order)
      {
        endRoundLedger(actor);
        expireTemporaryBarrier(actor);
        tickRelentlessBlows(actor);
        tickGatherStrength(actor);
      }
    beginRoundModes(runtimeA, runtimeB, policies, { random, log }, round, rules.distanceST);

    for (const actor of order)
    {
      if (!actor.alive) continue;

      const initiativeBeforeTurn = actor.initiativeRoll;
      log.push({ kind: "turnStart", round, actorId: actor.snapshot.id });
      beginOpponentPerkTurn(actor);

      tickStatuses(actor, random, log);
      checkLethalHealth(actor, log);
      tickControls(actor);
      tickBuffs(actor, log);
      tickMultipliers(actor);
      tickForbiddenTags(actor);
      tickForbiddenActions(actor);
      if (actor.critSuppressedRemaining > 0) actor.critSuppressedRemaining -= 1;
      beginCunningTurn(actor, log);

      // Turn-triggered effects retain the wearer's turn and elimination checkpoints.
      const opponent = firstLivingOpponent(state, actor);
      if (opponent && canAct(actor) && !actor.prone) autoCastModes(actor, opponent, random, log);

      if (canAct(actor) && !actor.prone)
      {
        if (opponent?.alive)
        {
          takeTurn(actor, opponent, policies, random, log, maxActionsPerTurn, rules);
        }
      }
      else if (actor.alive)
      {
        log.push({ kind: "pass", actorId: actor.snapshot.id, reason: actor.prone ? "wstawanie po obaleniu" : "controlled" });
      }

      finishTurn(actor, round, log);
      if (actor.initiativeRoll !== initiativeBeforeTurn) reorder = true;
      if (actor.alive && actor.prone)
      {
        standUp(actor, rng, log);
        reorder = true;
      }

      const living = state.combatants.filter(c => c.alive);
      if (living.length <= 1)
      {
        endReason = living.length === 1 ? "knockout" : "draw";
        break outer;
      }
    }
    for (const actor of order) expireFalseFeint(actor, log);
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
  rules: TurnRules,
): void
{
  const policy = policies.get(actor.snapshot.id)!;
  // A standard maneuver accompanies a weapon attack. A full-round maneuver
  // occupies the whole standard phase. Initiative never creates a second budget.
  let supplement: ManeuverDefinition | undefined;
  let addition: AttributeAddition | undefined;
  let rollModsBeforeManeuver = actor.rollMods.length;
  let maneuverRollCount = 0;
  const proactive = availableProactiveManeuvers(actor, opponent)
    .filter(a => a.kind !== "maneuver" || !beforeAttackManeuver(a.maneuver));
  const kick = proactive.find(a => a.kind === "maneuver" && a.maneuver.warrior === "trickKick");
  const maneuvers = kick ? proactive.filter(a => a.kind !== "maneuver" || a.maneuver.warrior !== "trickKick") : proactive;
  if (!maneuvers.length && maxActionsPerTurn > 0) skipUnavailableManeuver(actor, opponent, policy, log);
  if (maneuvers.length && maxActionsPerTurn > 0)
  {
    const pick = policy.chooseAction(actor, opponent, [{ kind: "pass" }, ...maneuvers], {
      kind: "maneuverChoice", distanceST: rules.distanceST, deferred: kick?.kind === "maneuver" ? kick.maneuver.name : undefined,
    });
    if (pick.kind === "maneuver" && maneuvers.some(a => a.kind === "maneuver" && a.maneuver === pick.maneuver))
    {
      const { maneuver } = pick;
      const second = maneuver.warrior === "perfection" ? actor.snapshot.perfectionStance : undefined;
      if (maneuver.warrior && !second) supplement = maneuver;
      addition = declareAttributeBlow(actor, maneuver.warrior);
      // Spend the opportunity on declaration. A later counterattack can open a fresh one.
      if (maneuver.warrior === "revenge") actor.hurtBy?.delete(opponent.snapshot.id);
      recordAction(actor, pick);
      log.push({
        ...(second && { perfection: {
          name: second.name, grade: activeModeGrade(projectedStance(actor, second)), ownTurns: maneuver.grade + 1,
        } }),
        ...(addition && { reductionChange: addition.reduction }),
        ...(maneuver.warrior === "tailTuck" && declareTailTuck(actor, maneuver.grade)),
        ...(maneuver.warrior === "wingSpread" && { wingSpread: declareWingSpread(actor, rules.legacyInitiative) }),
        kind: "maneuver", actorId: actor.snapshot.id, targetId: opponent.snapshot.id,
        maneuverId: maneuver.id, maneuverName: maneuver.name, castTime: maneuver.castTime, cooldown: maneuver.cooldown,
      });
      if (second && enterSecondaryStance(actor, opponent, second, { random, log }))
        actor.perfection = { maneuverId: maneuver.id, ownTurns: maneuver.grade + 1 };
      declareAdrenaline(actor, maneuver, log);
      applyEffects(maneuver.effects, actor, opponent, {
        random, log, maneuverAttack: true,
        reviewedClawRoll: canApplyClawRoll(maneuver, actor),
        beforeDamage(source, target, category, damage)
        {
          if (!canAct(source) || isStaggered(source)) return false;
          const reaction = reactToAttack(target, source, policies, random, log, category, { kind: "maneuver", maneuver, damage }, rules);
          if (!canAct(source) || isStaggered(source) || !target.alive || isActionForbidden(source, "maneuvers")) return false;
          return reaction.antiCleaveId ? { antiCleaveId: reaction.antiCleaveId } : true;
        },
        onDamage: target => checkLethalHealth(target, log),
      });
      maneuverRollCount = actor.rollMods.length - rollModsBeforeManeuver;
      checkLethalHealthForBoth(actor, opponent, log);
      if (!canAct(actor) || !opponent.alive) return;
    }
  }

  if (maxActionsPerTurn > 0 && actor.snapshot.maneuvers.some(beforeAttackManeuver))
  {
    tryBeforeAttack(actor, opponent, policy, policies, random, log, rules);
    if (!canAct(actor) || !opponent.alive) return;
  }

  // Only damage spells have an attack implementation. Independent instant
  // actions and the ordinary attack draw from the same ledger as reactions.
  for (let i = 0; i < maxActionsPerTurn; i++)
  {
    const attack = availableAttack(actor);
    const spells = availableSpells(actor);
    const options: AttackAction[] = attack ? [attack, ...spells] : spells;
    if (!options.length)
    {
      if (i === 0 && isActionForbidden(actor, "attack"))
        log.push({ kind: "pass", actorId: actor.snapshot.id, reason: "attackForbidden" });
      else if (i === 0 && actor.reloadTurns)
        log.push({ kind: "pass", actorId: actor.snapshot.id, reason: "przerwa po strzale" });
      return;
    }

    const pick = options.length > 1 ? policy.chooseAction(actor, opponent, options) : options[0]!;
    const chosen = options.find(a => a.kind === pick.kind
      && (a.kind !== "spell" || (pick.kind === "spell" && pick.spell === a.spell))) ?? options[0]!;
    const window: ReactionWindow = chosen.kind === "attack" ? "zwyczajne"
      : chosen.kind === "ranged" && actor.snapshot.attackKind === "rangedPhysical" ? "shot" : "blokowane";
    const immediate = kick && chosen.kind === "attack" ? declareKick(actor, opponent, policy, log) : undefined;
    const shot = chosen.kind === "ranged" && (supplement?.warrior === "sureShot" || supplement?.warrior === "steadyShot" || isWarriorShot(supplement?.warrior))
      ? supplement.warrior : undefined;
    const reaction = reactToAttack(opponent, actor, policies, random, log, window,
      { kind: "attack", action: chosen, supplement, last: i + 1 >= maxActionsPerTurn }, rules,
      chosen.kind === "attack" && isUnarmedAttack(actor.snapshot), shot);
    if (!canAct(actor) || !opponent.alive) return;
    const legal = chosen.kind === "spell"
      ? availableSpells(actor).some(a => a.spell === chosen.spell)
      : !!availableAttack(actor);
    if (!legal) return;

    if (!rules.legacyManeuverInterruptions && isStaggered(actor))
    {
      // The declaration already spent its costs. Only the unresolved additions to this attack are lost.
      supplement = undefined;
      actor.rollMods.splice(rollModsBeforeManeuver, maneuverRollCount);
      maneuverRollCount = 0;
    }
    if (supplement && (supplement.warrior === "sureBlow" || supplement.warrior === "sureShot" || supplement.warrior === "steadyShot" ||
      supplement.warrior === "snakeMove" || isProfileRule(supplement.warrior) ||
      isBestiaryRule(supplement.warrior) || isAdvancedShot(supplement.warrior) || isAssassinAttack(supplement.warrior))
      && (isActionForbidden(actor, "maneuvers") || isTagForbidden(actor, supplement.tags, "maneuvers")))
      supplement = undefined;
    const queuedRolls = actor.rollMods;
    executeAttack(actor, opponent, chosen, random, log, rules, policy, reaction, supplement, immediate, addition);
    if (chosen.kind === "spell" && maneuverRollCount && actor.rollMods.length)
    {
      // Adjust the maneuver's slice after spell-eligible rolls have been spent.
      const maneuverRolls = queuedRolls.slice(rollModsBeforeManeuver, rollModsBeforeManeuver + maneuverRollCount);
      maneuverRollCount = rollModifiersAfterSpell(actor, maneuverRolls).length;
      rollModsBeforeManeuver = rollModifiersAfterSpell(actor, queuedRolls.slice(0, rollModsBeforeManeuver)).length;
    }
    else maneuverRollCount = 0;
    if (chosen.kind !== "spell" && (supplement?.warrior === "snakeMove" || isProfileRule(supplement?.warrior) ||
      isBestiaryRule(supplement?.warrior) || isAdvancedShot(supplement?.warrior) || isAssassinAttack(supplement?.warrior) ||
      isPhysicalTrickContest(supplement?.warrior))) supplement = undefined;
    recordAction(actor, chosen);
    checkLethalHealthForBoth(actor, opponent, log);
    if (!canAct(actor) || !opponent.alive) return;
  }
}

function tryBeforeAttack(
  actor: CombatantRuntime, opponent: CombatantRuntime, policy: ActionPolicy, policies: Map<string, ActionPolicy>,
  random: () => number, log: CombatLogBuilder, rules: TurnRules,
): void
{
  const choices = availableProactiveManeuvers(actor, opponent)
    .filter(a => a.kind === "maneuver" && beforeAttackManeuver(a.maneuver));
  if (!choices.length)
  {
    skipUnavailableManeuver(actor, opponent, policy, log, "beforeAttack");
    return;
  }
  const choice = policy.chooseAction(actor, opponent, [{ kind: "pass" }, ...choices], { kind: "beforeAttack", distanceST: rules.distanceST });
  if (choice.kind !== "maneuver" || !choices.some(a => a.kind === "maneuver" && a.maneuver === choice.maneuver)) return;
  const { maneuver } = choice;
  recordAction(actor, choice);
  log.push({
    ...(maneuver.warrior === "flash" && { flash: flashChanges(actor) }),
    kind: "maneuver", actorId: actor.snapshot.id, targetId: opponent.snapshot.id,
    maneuverId: maneuver.id, maneuverName: maneuver.name, castTime: maneuver.castTime, cooldown: maneuver.cooldown,
  });
  if (maneuver.warrior === "flash")
  {
    flashStances(actor, opponent, { random, log });
    return;
  }
  reactToAttack(opponent, actor, policies, random, log, bestiarySaveDamageType("bansheeCry"), {
    kind: "maneuver", maneuver,
    damage: { amount: 0, grade: 0, bonus: expectedBestiarySaveDamage(opponent, "bansheeCry", maneuver.grade) },
  }, rules);
  if (!canAct(actor) || isStaggered(actor) || !opponent.alive || isActionForbidden(actor, "maneuvers") ||
    isActionForbidden(actor, "attack") || isTagForbidden(actor, maneuver.tags, "maneuvers")) return;
  applyBansheeCry(actor, opponent, maneuver, random, log);
  checkLethalHealth(opponent, log);
}

type AttackAction = Extract<Action, { kind: "attack" | "ranged" | "spell" }>;

function executeAttack(
  actor: CombatantRuntime,
  opponent: CombatantRuntime,
  action: AttackAction,
  random: () => number,
  log: CombatLogBuilder,
  rules: TurnRules,
  policy: ActionPolicy,
  { aegisActive, antiCleaveId, deflected, antiZeal, sixthSense }: AttackReaction,
  supplement?: ManeuverDefinition,
  kick?: ManeuverDefinition,
  addition?: AttributeAddition,
): void
{
  const { distanceST } = rules;
  const before = { ...opponent.defenseSpent };
  const barrier = barrierAtImpact(opponent);
  const staggered = isStaggered(actor);
  const suppressCrit = suppressCriticals(actor);
  const melee = action.kind === "attack";
  const physicalShot = action.kind === "ranged" && actor.snapshot.attackKind === "rangedPhysical";
  const additions = melee || (physicalShot && isPhysicalTrickContest(supplement?.warrior))
    ? resolveBlowAdditions(actor, opponent, supplement, kick, random, log) : undefined;
  const attributeHit = addition && additions?.marker === addition.kind ? addition : undefined;
  const incomingUnarmed = melee && isUnarmedAttack(actor.snapshot);
  const modeDefense = modeDefenseTrace(opponent, { melee, incomingUnarmed });
  const physical = melee || physicalShot;
  const bleedingRank = additions?.duelContest?.bleedingStrike;
  const attackDice = physical
    ? assassinAttackModifiers(supplement, actor.snapshot.assassinDice, additions?.duelContest?.criticalPowerOverride)
    : undefined;
  const assassinDice = physical && sixthSense ? { ...attackDice, sixthSense: { pool: actor.snapshot.assassinDice?.sixthSensePool } } : attackDice;
  const gatherStrength = physical ? prepareGatherStrength(actor, supplement) : undefined;
  const gatherStrengthStarted = gatherStrength && !actor.gatherStrength;
  if (gatherStrengthStarted) actor.gatherStrength = gatherStrength;
  const traitBonus = physical ? resolveBestiaryAttackBonus(actor, opponent, supplement, random, log) : undefined;
  const perkApplies = (opponent.opponentPerks?.steelResistance || actor.opponentPerks?.activeRiposte)
    && (action.kind === "spell" || selectDefaultOffense(actor.snapshot));
  const steelResistance = perkApplies ? consumeSteelResistance(opponent, actor) : undefined;
  const riposte = perkApplies && physical ? riposteAgainst(actor, opponent) : undefined;
  const strike = physical
    ? prepareStrike(
      actor, opponent, policy, supplement,
      (additions?.damage ?? 0) + (attributeHit?.damage ?? 0) + (traitBonus ?? 0) + (riposte?.amount ?? 0) + (gatherStrength?.damage ?? 0),
    ) : undefined;
  if (action.kind === "attack" && additions)
  {
    const { marker, piercingBonus, shield, relentlessBonus } = additions;
    // The defender has reacted. Read current immunity and stagger before the single hit.
    const claws = actor.rollMods.some(usesClaws) ? clawsDice(actor, opponent, aegisActive) : undefined;
    const rollMods = claws ? actor.rollMods.map(mod => usesClaws(mod)
      ? { ...mod, bonus: claws.own + claws.opponent } : mod) : actor.rollMods;
    const weapon = marker === "knightlyMove" ? knightWeapon(actor) : undefined;
    const result = resolveAttack(actor.snapshot, opponent.snapshot, random, {
      knightWeapon: weapon,
      meleeManeuver: additions.meleeManeuver,
      contestDamageDie: additions.duelContest?.die,
      contestDamageType: additions.duelContest?.damageType,
      assassinDice,
      snakeMove: marker === "snakeMove",
      cleave: marker === "cleave",
      rend: marker === "rend",
      devilPunishment: marker === "devilPunishment",
      chessSwap: marker === "chessSwap",
      antiCleaveId, deflected, antiZeal,
      defenderProne: opponent.prone,
      defenderIncapacitated: !rules.legacyDuel && !canAct(opponent),
      attackerStaggered: staggered,
      defenderStaggered: isStaggered(opponent),
      disabledGuards: !canAct(opponent),
      attackerBuffs: activeBuffProfiles(actor, "melee"),
      defenderBuffs: attackDefenseProfiles(opponent, aegisActive, incomingUnarmed),
      defenseSpent: opponent.defenseSpent,
      temporaryReductionCapacity: steelResistance?.rank,
      rollMods,
      legacyW16: actor.legacyW16,
      legacyFollowUpStrike: rules.legacyFollowUpStrike,
      ...strike?.modifiers,
      suppressCrit,
    });
    actor.rollMods = []; // consumed by this attack
    const dealt = applyDamageMultipliers(result.dealt, attackMultipliers(actor, opponent));
    const attackModifiers = modeDamageContributions(actor, "melee");
    actor.lastAttack = { critical: result.critical, dealt };
    const effects = finishStrike(strike, actor, opponent, result.warriorDice, true, log);
    const hpBefore = opponent.currentHp;
    const impact = dealWeaponHit(opponent, dealt, actor.snapshot.id, marker === "impale");
    log.push({
      kind: "attack", castTime: "Standardowa",
      ...(result.snakeMove && { snakeMove: result.snakeMove }),
      ...effects,
      ...(riposte && { riposte }),
      ...(result.antiZeal && { antiZeal: result.antiZeal }),
      ...(result.deflectedWeapon && { deflectedWeapon: result.deflectedWeapon }),
      ...(steelResistance && { steelResistance: {
        ...steelResistance, amount: Math.min(steelResistance.rank, result.breakdown.temporaryReduction ?? 0),
      } }),
      ...(piercingBonus !== undefined && { piercingBonus }),
      ...(attributeHit && { attributeHit }),
      ...(additions.meleeManeuver && { meleeManeuver: additions.meleeManeuver }),
      ...(result.contestDie && { contestDie: result.contestDie }),
      ...(relentlessBonus && { relentlessBonus }),
      ...(result.cleaveBonus !== undefined && { cleaveBonus: result.cleaveBonus }),
      ...(result.rend && { rend: result.rend }),
      ...(gatherStrength && { gatherStrength }),
      ...(result.chessSwap && { chessSwap: result.chessSwap }),
      ...(result.devilPunishment && { devilPunishment: result.devilPunishment }),
      ...(result.antiCleave && { antiCleave: result.antiCleave }),
      ...(shield && { shieldBonus: shield.damage }),
      ...(weapon && { knightWeapon: weapon }),
      ...(result.proneWeapon && { proneWeapon: result.proneWeapon }),
      ...(result.advantageDie && { advantageDie: result.advantageDie }),
      ...(result.martialParry && { martialParry: result.martialParry }),
      ...(result.martialDamage && { martialDamage: result.martialDamage }),
      ...(claws && { claws }),
      ...(result.followUpStrike && { followUpStrike: result.followUpStrike }),
      ...(result.followUpStrikePending && { followUpStrikePending: result.followUpStrikePending }),
      defense: defenseTrace(opponent, before, barrier, result.breakdown.resistance, result.breakdown.criticalReduction, modeDefense),
      ...(attackModifiers && { attackModifiers }),
      ...(staggered && { staggered }),
      ...(result.weaponFocus && { weaponFocus: result.weaponFocus }),
      actorId: actor.snapshot.id,
      targetId: opponent.snapshot.id,
      raw: result.raw,
      reduced: result.raw - dealt,
      dealt,
      critical: result.critical,
      ...impact,
      resistance: result.breakdown.resistance,
      reduction: result.breakdown.reduction,
      immunityDice: result.breakdown.immunityDice,
      ...(result.assassinDice && { assassinDice: result.assassinDice }),
    });
    if (bleedingRank) applyBleedingStrike(actor, opponent, bleedingRank, hpBefore - opponent.currentHp, log);
    applyFoulBreath(actor, opponent, supplement, random, log);
    if (shield?.knockdownSt !== undefined)
    {
      checkLethalHealth(opponent, log);
      if (opponent.alive && resolveShieldAttackKnockdown(actor, opponent, shield.knockdownSt, random, log))
        opponent.prone = true;
    }
  }
  else if (action.kind === "ranged")
  {
    const kind = actor.snapshot.attackKind === "rangedMagic" ? "rangedMagic" : "rangedPhysical";
    const result = resolveRangedAttack(actor.snapshot, opponent.snapshot, random, {
      distanceST,
      category: rangedCategory(kind),
      shotManeuver: supplement?.warrior === "sureShot" || supplement?.warrior === "steadyShot" || isWarriorShot(supplement?.warrior) ? supplement?.warrior : undefined,
      shotGrade: supplement?.grade,
      snakeMove: supplement?.warrior === "snakeMove",
      assassinDice,
      devilPunishment: supplement?.warrior === "devilPunishment",
      antiCleaveId, deflected, antiZeal,
      shotReflex: activeShotReflex(opponent),
      disabledGuards: !canAct(opponent),
      defenderStaggered: isStaggered(opponent),
      attackerStaggered: isStaggered(actor),
      attackerBuffs: activeBuffProfiles(actor, kind),
      defenderBuffs: attackDefenseProfiles(opponent, aegisActive),
      defenseSpent: opponent.defenseSpent,
      temporaryReductionCapacity: steelResistance?.rank,
      rollMods: actor.rollMods,
      legacyW16: actor.legacyW16,
      ...strike?.modifiers,
      suppressCrit,
    });
    actor.rollMods = []; // consumed by this attack
    const dealt = result.hit ? applyDamageMultipliers(result.dealt, attackMultipliers(actor, opponent)) : 0;
    const attackModifiers = result.hit ? modeDamageContributions(actor, kind) : undefined;
    actor.lastAttack = { critical: result.critical, dealt };
    const effects = finishStrike(strike, actor, opponent, result.warriorDice, result.hit, log);
    const hpBefore = opponent.currentHp;
    const impact = result.hit
      ? dealWeaponHit(opponent, dealt, actor.snapshot.id, physical && supplement?.warrior === "impale")
      : { remainingHp: opponent.currentHp };
    const dissonance = result.hit && kind === "rangedPhysical" && supplement?.warrior === "dissonanceShot"
      ? resolveDissonance(opponent, hpBefore - opponent.currentHp, random) : undefined;
    log.push({
      kind: "rangedAttack", castTime: "Standardowa",
      ...(dissonance && { dissonance }),
      ...(result.snakeMove && { snakeMove: result.snakeMove }),
      ...(result.stWithoutCover !== undefined && { stWithoutCover: result.stWithoutCover }),
      ...(result.shotTest && { shotTest: result.shotTest }),
      ...(result.warriorShot && { warriorShot: result.warriorShot }),
      ...(gatherStrength && (result.hit || gatherStrengthStarted) && { gatherStrength }),
      ...(result.devilPunishment && { devilPunishment: result.devilPunishment }),
      ...(result.antiCleave && { antiCleave: result.antiCleave }),
      ...effects,
      ...(result.hit && riposte && { riposte }),
      ...(result.antiZeal && { antiZeal: result.antiZeal }),
      ...(result.deflectedWeapon && { deflectedWeapon: result.deflectedWeapon }),
      ...(steelResistance && { steelResistance: {
        ...steelResistance, amount: Math.min(steelResistance.rank, result.breakdown?.temporaryReduction ?? 0),
      } }),
      ...(staggered && kind === "rangedPhysical" && { staggered }),
      ...(result.breakdown && {
        immunityRemoved: result.breakdown.immunityDice,
        defense: defenseTrace(opponent, before, barrier, result.breakdown.resistance, result.breakdown.criticalReduction, modeDefense),
      }),
      ...(attackModifiers && { attackModifiers }),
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
      ...impact,
      ...(result.assassinDice && { assassinDice: result.assassinDice }),
    });
    if (bleedingRank && result.hit) applyBleedingStrike(actor, opponent, bleedingRank, hpBefore - opponent.currentHp, log);
    if (dissonance) applyDissonance(opponent, dissonance, log);
    if (result.hit && kind === "rangedPhysical") applyFoulBreath(actor, opponent, supplement, random, log);
  }
  else if (action.kind === "spell")
  {
    const result = resolveRangedAttack(actor.snapshot, opponent.snapshot, random, {
      distanceST,
      category: rangedCategory("rangedMagic"),
      antiCleaveId,
      disabledGuards: !canAct(opponent),
      defenderStaggered: isStaggered(opponent),
      attackerStaggered: isStaggered(actor),
      attackerBuffs: activeBuffProfiles(actor, "rangedMagic"),
      defenderBuffs: attackDefenseProfiles(opponent, aegisActive),
      defenseSpent: opponent.defenseSpent,
      temporaryReductionCapacity: steelResistance?.rank,
      rollMods: actor.rollMods,
      legacyW16: actor.legacyW16,
      offenseOverride: action.spell.offense,
      suppressCrit,
    });
    actor.rollMods = rollModifiersAfterSpell(actor);
    const dealt = result.hit ? applyDamageMultipliers(result.dealt, attackMultipliers(actor, opponent)) : 0;
    const attackModifiers = result.hit ? modeDamageContributions(actor, "rangedMagic") : undefined;
    actor.lastAttack = { critical: result.critical, dealt };
    const remainingHp = result.hit ? dealDamage(opponent, dealt, false, actor.snapshot.id) : opponent.currentHp;
    // Essence is deducted in recordAction (called right after); report the value it will hold.
    const remainingEssence = actor.resources.essence - action.spell.costEssence;
    log.push({
      kind: "spellCast", castTime: action.spell.castTime, cooldown: action.spell.cooldown,
      ...(result.antiCleave && { antiCleave: result.antiCleave }),
      ...(actor.rollMods.length > 0 && { retainedMeleeRolls: actor.rollMods.length }),
      ...(steelResistance && { steelResistance: { ...steelResistance, amount: result.breakdown?.temporaryReduction ?? 0 } }),
      ...(result.breakdown && {
        immunityRemoved: result.breakdown.immunityDice,
        defense: defenseTrace(opponent, before, barrier, result.breakdown.resistance, result.breakdown.criticalReduction, modeDefense),
      }),
      ...(attackModifiers && { attackModifiers }),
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

type AttackReaction = { aegisActive: boolean; antiCleaveId?: string; deflected?: boolean; antiZeal?: boolean; sixthSense?: true };

function chooseSixthSenseDie(attacker: CombatantRuntime, window: ReactionWindow, declaration: Declaration): SixthSenseDie | undefined
{
  if (declaration.kind !== "attack" || (window !== "zwyczajne" && window !== "shot")) return;
  const base = selectDefaultOffense(attacker.snapshot);
  if (!base) return;
  const preferences = attacker.snapshot.assassinDice;
  const offense = effectiveOffense(base, activeBuffProfiles(attacker, attacker.snapshot.attackKind));
  const move = declaration.supplement?.warrior === "assassinMove" && !isStaggered(attacker) && {
    weapon: preferences?.weapon, pool: preferences?.assassinMovePool,
  };
  const pools = move ? convertAssassinDie(offense, move).offense : offense;
  const mods = attacker.legacyW16 ? attacker.rollMods.filter(mod => mod.modifier !== "extraDie") : attacker.rollMods;
  return selectSixthSenseDie(pools, preferences?.sixthSensePool, mods, window === "zwyczajne");
}

/** Reactions resolve before rolling an independent damaging action. */
function reactToAttack(
  defender: CombatantRuntime,
  attacker: CombatantRuntime,
  policies: Map<string, ActionPolicy>,
  random: () => number,
  log: CombatLogBuilder,
  window: ReactionWindow,
  declaration: Declaration,
  { distanceST, legacyReactionWindows, legacySpellEstimate }: TurnRules,
  unarmed = false,
  shotManeuver?: ShotManeuver,
): AttackReaction
{
  // A reaction never opens another reaction window. One immediate and
  // one over-immediate maneuver may share a window if both remain legal.
  const policy = policies.get(defender.snapshot.id)!;
  let aegisActive = false;
  let antiCleaveId: string | undefined;
  let deflected = false;
  let antiZeal = false;
  let sixthSense: true | undefined;
  for (let i = 0; i < 2; i++)
  {
    const sixthSenseDie = !sixthSense && defender.snapshot.maneuvers.some(m => m.warrior === "sixthSense")
      ? chooseSixthSenseDie(attacker, window, declaration) : undefined;
    const reactive = availableReactiveManeuvers(
      defender, window, unarmed, declaration.kind === "attack", legacyReactionWindows, !!sixthSenseDie,
    );
    if (!reactive.length)
    {
      if (i === 0 && policy.decide && defender.snapshot.maneuvers.some(isReactiveManeuver))
        explainBlockedReaction(defender, attacker, policy, declaredThreat(attacker, defender, window, declaration, distanceST), log);
      break;
    }
    const bypassesReaction = reactive.some(action => action.kind === "maneuver" && !reactionDefenseApplies(action.maneuver, window));
    const spell = declaration.kind === "attack" && declaration.action.kind === "spell" ? declaration.action.spell : undefined;
    const aegisAvailable = reactive.some(action => action.kind === "maneuver" && action.maneuver.warrior === "devilAegis");
    const scoreDeclaredSpell = !legacySpellEstimate && !!spell && aegisAvailable;
    const estimatesReduction = reactive.some(action => action.kind === "maneuver" &&
      (action.maneuver.warrior === "antiZeal" || action.maneuver.warrior === "strikeDeflection" ||
        action.maneuver.warrior === "antiCleave" || action.maneuver.warrior === "gloveGuard" ||
        action.maneuver.warrior === "falseFeint" || action.maneuver.warrior === "sixthSense"));
    const flashAvailable = reactive.some(action => action.kind === "maneuver" && action.maneuver.warrior === "flash");
    const threat = policy.decide || bypassesReaction || scoreDeclaredSpell || estimatesReduction || flashAvailable
      ? declaredThreat(attacker, defender, window, declaration, distanceST) : undefined;
    const shotGrade = shotManeuver && declaration.kind === "attack" ? declaration.supplement?.grade : undefined;
    const magicAttack = threat && window === "blokowane" && declaration.kind === "attack" && (aegisActive || aegisAvailable || estimatesReduction || antiCleaveId || flashAvailable ||
      reactive.some(action => action.kind === "maneuver" && action.maneuver.warrior === "vampireBarrier"))
      ? { distanceST, ...(spell && { spell }), ...(scoreDeclaredSpell && { scoreDeclaredSpell }) } : undefined;
    const pendingDefense = { ...(aegisActive && { aegisActive }), ...(antiCleaveId && { antiCleaveActive: true }) };
    const choice = policy.chooseAction(defender, attacker, [{ kind: "pass" }, ...reactive],
      window === "shot" ? { kind: "shotReaction", distanceST, shotManeuver, ...(shotGrade && { shotGrade }), ...(threat && { threat }), ...pendingDefense }
        : threat ? { kind: "reaction", threat, ...(magicAttack && { magicAttack }), ...(flashAvailable && { distanceST }), ...pendingDefense } : undefined);
    if (choice.kind !== "maneuver" || !reactive.some(a => a.kind === "maneuver" && a.maneuver === choice.maneuver)) break;
    const { maneuver } = choice;
    recordAction(defender, choice);
    const restored = applyRestoredReaction(defender, maneuver.warrior);
    const gloveGuard = maneuver.warrior === "gloveGuard" ? applyGloveGuard(defender) : undefined;
    if (restored.devilAegis) aegisActive = true;
    if (maneuver.warrior === "antiCleave" && canAntiCleave(window)) antiCleaveId = maneuver.id;
    const sixthSenseReaction = maneuver.warrior === "sixthSense" && sixthSenseDie;
    if (sixthSenseReaction) sixthSense = true;
    log.push({
      ...(maneuver.warrior === "flash" && { flash: flashChanges(defender) }),
      ...declareDefense(defender, maneuver, unarmed),
      ...restored,
      ...(gloveGuard && { gloveGuard }),
      ...(sixthSenseReaction && { sixthSense: { ...sixthSenseReaction, immunity: SIXTH_SENSE_IMMUNITY } }),
      kind: "reaction", actorId: defender.snapshot.id, targetId: attacker.snapshot.id,
      maneuverId: maneuver.id, maneuverName: maneuver.name, castTime: maneuver.castTime, cooldown: maneuver.cooldown,
    });
    if (maneuver.warrior === "strikeDeflection")
      deflected = resolveDeflection(defender, attacker, random, event => log.push(event));
    if (maneuver.warrior === "falseFeint") resolveDuelContest(defender, attacker, "falseFeint", maneuver.grade, random, log);
    if (maneuver.warrior === "antiZeal") antiZeal = true;
    if (maneuver.warrior === "flash") flashStances(defender, attacker, { random, log });
    applyEffects(maneuver.effects, defender, attacker, {
      random, log, maneuverAttack: true, onDamage: target => checkLethalHealth(target, log),
    });
    if (maneuver.warrior === "bansheeCry") applyBansheeCry(defender, attacker, maneuver, random, log);
    checkLethalHealthForBoth(attacker, defender, log);
    if (!canAct(attacker) || !canAct(defender)) break;
  }
  return { aegisActive, antiCleaveId, deflected, antiZeal, sixthSense };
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
      const defense = defenseForHit(runtime.snapshot, activeBuffProfiles(runtime), isStaggered(runtime), !canAct(runtime), runtime.prone);
      const before = { ...runtime.defenseSpent };
      const barrier = barrierAtImpact(runtime);
      const modes = modeDefenseTrace(runtime, { prone: true });
      const { dealt, resistance } = resolveDamageReduction(amount, defense, status.tick.damageType, runtime.defenseSpent);
      const remainingHp = dealDamage(runtime, dealt, bypassesBarrier(status.tick.damageType), status.sourceId);
      log.push({ kind: "statusTick", targetId: runtime.snapshot.id, status: status.status, amount, remainingHp,
        ...(status.bleedingStrike && { bleedingStrike: status.bleedingStrike }),
        defense: defenseTrace(runtime, before, barrier, resistance, 0, modes) });
      checkLethalHealth(runtime, log);
      if (!runtime.alive) break;
    }

    if (status.status === "stagger" || status.status === "stun")
    {
      survivors.push(status);
      continue;
    }
    status.remaining -= 1;
    if (status.remaining > 0)
    {
      survivors.push(status);
    }
    else
    {
      log.push({ kind: "statusExpired", targetId: runtime.snapshot.id, status: status.status,
        ...(status.bleedingStrike && { bleedingStrike: status.bleedingStrike }) });
    }
  }

  runtime.statuses = survivors;
}

function tickControls(runtime: CombatantRuntime): void
{
  runtime.controls = runtime.controls
    .filter(c => c.control === "stun" || --c.remaining > 0);
}

function tickBuffs(runtime: CombatantRuntime, log: CombatLogBuilder): void
{
  runtime.activeBuffs = runtime.activeBuffs.filter(buff => {
    if (buff.modeSlot || buff.roundEnd || buff.elusiveness || --buff.remaining > 0) return true;
    if (buff.modeSource) log.push({ kind: "modeLifecycle", actorId: runtime.snapshot.id, modeSource: buff.modeSource,
      change: "effectExpired", effect: buff.profile.id, reason: "początek tury" });
    return false;
  });
}

function tickMultipliers(runtime: CombatantRuntime): void
{
  runtime.activeMultipliers = runtime.activeMultipliers
    .map(m => ({ ...m, remaining: m.remaining - 1 }))
    .filter(m => m.remaining > 0);
}

function autoCastModes(actor: CombatantRuntime, opponent: CombatantRuntime, random: () => number, log: CombatLogBuilder): void
{
  for (const active of [...activeStances(actor), actor.activeState])
  {
    if (!active) continue;
    const slot = active === actor.activeState ? "state" : "stance";
    if (slot === "stance" && (isStaggered(actor) || !activeStances(actor).includes(active))) continue;
    const effects = turnModeEffects(active);
    if (effects.length === 0) continue;

    applyModeEffects(effects, slot, actor, opponent, { random, log, onDamage: target => checkLethalHealth(target, log) }, false, active);
    checkLethalHealthForBoth(actor, opponent, log);
    if (!canAct(actor) || !opponent.alive) return;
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

function finishTurn(actor: CombatantRuntime, round: number, log: CombatLogBuilder): void
{
  if (actor.reloadTurns && --actor.reloadTurns === 0) actor.reloadTurns = undefined;
  actor.rollMods = [];
  actor.controls = actor.controls.filter(c => c.control !== "stun" || --c.remaining > 0);
  actor.statuses = actor.statuses.filter(status =>
  {
    if (status.status !== "stagger" && status.status !== "stun") return true;
    if (--status.remaining > 0) return true;
    log.push({ kind: "statusExpired", targetId: actor.snapshot.id, status: status.status });
    return false;
  });
  finishAdrenalineTurn(actor, log);
  finishCunningTurn(actor, log);
  const stanceTimers = finishStanceTurn(actor, log);
  const usingReserve = actor.alive && actor.currentHp <= 0;
  if (usingReserve) actor.roundsDowned++;
  const determinationLeft = actor.snapshot.lethalRounds - actor.roundsDowned;
  syncStanceSuspension(actor, log);
  const expiredRiposte = endOpponentPerkTurn(actor);
  const elusivenessExpired = advanceElusiveness(actor);
  log.push({
    kind: "turnEnd", round, actorId: actor.snapshot.id, ...stanceTimers,
    ...(usingReserve && { determinationLeft }),
    ...(expiredRiposte && { expiredRiposte }),
    ...(elusivenessExpired && { elusivenessExpired }),
  });
  if (usingReserve && determinationLeft <= 0)
  {
    actor.alive = false;
    log.recordElimination(actor.snapshot.id);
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
  syncStanceSuspension(runtime, log);

  const lethalHp = eliminationThreshold(runtime.snapshot);
  if (runtime.currentHp > lethalHp) return;

  runtime.alive = false;
  log.recordElimination(runtime.snapshot.id, lethalHp);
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
