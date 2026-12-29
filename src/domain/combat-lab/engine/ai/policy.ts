/**
 * Deterministic action-selection policies. The doc is explicit: "AI nie jest
 * wymagane" — combatants follow fixed, explainable strategies, not learned
 * behaviour. Policies are swappable so the Meta Analyzer can study how strategy
 * choice affects balance (v1.0, "dominujące strategie").
 */

import { expectedBestiaryDefenseGain, reactionProjection } from "./reactionProjection";
import { warriorScore } from "../warriorRuntime";
import { estimatedEffects } from "../graspingClaws";
import { activeBuffProfiles, isStaggered, modeApplies, suppressCriticals, toActiveMode, type ActiveMode, type CombatantRuntime } from "@/domain/combat-lab/engine/CombatState";
import { activeModeEffects, refreshModeRank } from "../modeLifecycle";
import { createSequencePolicy } from "./sequencePolicy";
import { reactionDefenseApplies, type Action, type ReactionWindow } from "@/domain/combat-lab/engine/actionEconomy";
import { selectDefaultOffense, type SnapshotMode, type SnapshotSpell } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { expectedOffenseDamage, expectedEffectDamage } from "@/domain/combat-lab/engine/ai/expectedDamage";
import { expectedManeuverValue, expectedStatProfile } from "@/domain/combat-lab/engine/ai/policyValue";
import { canCoverChangeShot } from "./suddenCover";
import { applyOffenseBuff } from "@/domain/characters/buffs/applyBuffProfile";
import { canApplyStatEffect } from "@/domain/combat-lab/effects/statBuff";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import { DISTANCE_ST, prepareRangedHitTest, rangedHitChance, type ShotManeuver } from "../resolveRangedAttack";
import { defenseForHit, effectiveOffense } from "../buffs";
import { attackDefenseProfiles } from "../restoredReactions";
import { applyImmunity } from "../rollOffense";
import { stripCritical } from "@/domain/characters/combat/Offense";
import { flashOffenseGain, projectStanceManeuver, secondaryStanceAttackBanDelta } from "./stanceProjection";

/** Public declaration and remaining legal opportunities. No rolls or future policy decisions. */
export type AttackThreat = Readonly<{
  window: ReactionWindow;
  source: "maneuver" | "attack" | "spell";
  expectedDamage: number;
  expectedBreath?: number;
  directDamageChance?: number;
  impale?: true;
  devilPunishment?: true;
  chessSwap?: true;
  knightlyMove?: true;
  precisionChance?: number;
  assassinDice?: import("../assassinDice").AssassinAttackModifiers;
  contestDie?: { chance: number; lowKick: boolean };
  possibleFollowUp: number;
  controlRisk: boolean;
}>;

export type PolicyDecision = { action: Action; reason: string; alternative?: string };

export type ActionContext =
  | { readonly kind: "reaction"; readonly threat: AttackThreat; readonly aegisActive?: boolean; readonly antiCleaveActive?: boolean;
      readonly distanceST?: number;
      readonly magicAttack?: { readonly distanceST: number; readonly spell?: SnapshotSpell; readonly scoreDeclaredSpell?: boolean } }
  | { readonly kind: "shotReaction"; readonly threat?: AttackThreat; readonly aegisActive?: boolean; readonly antiCleaveActive?: boolean;
      readonly distanceST: number; readonly shotManeuver?: ShotManeuver; readonly shotGrade?: number }
  | { readonly kind: "maneuverChoice"; readonly distanceST: number; readonly deferred?: string }
  | { readonly kind: "stanceChoice"; readonly primary?: ActiveMode; readonly distanceST?: number }
  | { readonly kind: "beforeAttack"; readonly distanceST: number }
  | { readonly kind: "beforeMelee" };

export interface ActionPolicy
{
  readonly name: string;
  /** Allocate the sequence cursor per side and fight, including in a worker batch. */
  forFight?(legacy: boolean): ActionPolicy;
  skipUnavailable?(actor: CombatantRuntime, phase: "reaction" | "maneuver" | "beforeAttack"): string | undefined;
  decide?(self: CombatantRuntime, opponent: CombatantRuntime, available: Action[], context?: ActionContext): PolicyDecision;
  /**
   * Choose one action from `available` (never empty — callers pass at least a
   * "pass" fallback). Must be deterministic given identical inputs.
   */
  chooseAction(self: CombatantRuntime, opponent: CombatantRuntime, available: Action[], context?: ActionContext): Action;
}

/** Pick the highest-scoring action; stable on ties (keeps the first / a "pass"). */
function argmax(self: CombatantRuntime, opponent: CombatantRuntime, available: Action[], score: (self: CombatantRuntime, opponent: CombatantRuntime, action: Action) => number): Action
{
  let best = available[0]!;
  let bestScore = score(self, opponent, best);
  for (let i = 1; i < available.length; i++)
  {
    const s = score(self, opponent, available[i]!);
    if (s > bestScore)
    {
      best = available[i]!;
      bestScore = s;
    }
  }
  return best;
}

/**
 * Extra expected damage on THIS turn's attack from a maneuver's self-buffs
 * (stat mode "self" / profile buffs). Lets greedy value a "+2 do najbliższego
 * ataku" maneuver — which it previously ignored (no direct `damage` effect).
 */
function selfOffenseGain(self: CombatantRuntime, effects: Effect[]): number
{
  const offense = selectDefaultOffense(self.snapshot);
  if (!offense) return 0;
  const base = expectedOffenseDamage(offense);
  let gain = 0;
  for (const effect of effects)
  {
    if (effect.type === "roll" && effect.modifier === "meleeDamage" && self.snapshot.attackKind === "melee")
      gain += effect.grade ? effect.grade + 0.5 : effect.bonus ?? 0;
    const profile = effect.type === "stat" && effect.mode === "self" && canApplyStatEffect(effect, self.snapshot.usesShield)
      ? expectedStatProfile(effect, self)
      : effect.type === "buff"
        ? self.snapshot.buffProfiles.find(p => p.id === effect.profile.profileId)
        : undefined;
    if (profile) gain += Math.max(0, expectedOffenseDamage(applyOffenseBuff(offense, profile)) - base);
  }
  return gain;
}

/**
 * What switching stance is worth: the candidate's effects minus the ones the
 * combatant already gets from the stance it is standing in. A swap is only
 * chosen when it beats staying put, because "pass" scores 0 — so a fighter
 * never fidgets between equivalent stances at round start.
 */
export function stanceChangeScore(self: CombatantRuntime, stance: SnapshotMode, value: (effects: Effect[]) => number): number
{
  if (!self.legacyW13)
  {
    const candidate = toActiveMode(stance)!;
    refreshModeRank(self, candidate, "stance");
    return value(activeModeEffects(candidate)) - value(activeModeEffects(self.activeStance));
  }
  const candidate = stance.variantsByGrade[stance.baseGrade] ?? [];

  const active = self.activeStance;
  const currentGrade = active ? active.mode.baseGrade + active.rankBonus : 0;
  const current = active ? (active.mode.variantsByGrade[currentGrade] ?? active.mode.variantsByGrade[active.mode.baseGrade] ?? []) : [];

  return value(candidate) - value(current);
}

function basicAttackDamage(self: CombatantRuntime): number
{
  const offense = selectDefaultOffense(self.snapshot);
  if (!offense) return 0;

  const physicalDamage = self.snapshot.attackKind === "rangedMagic"
    ? 0
    : self.activeBuffs
      .filter(buff => modeApplies(self, buff))
      .reduce((sum, buff) => sum + (buff.physicalDamage ?? 0), self.gatherStrength?.damage ?? 0);
  return expectedOffenseDamage(offense) + physicalDamage;
}

export function damageScore(self: CombatantRuntime, opponent: CombatantRuntime, action: Action, distanceST?: number): number
{
  if (action.kind === "attack" || action.kind === "ranged") return basicAttackDamage(self);
  if (action.kind === "maneuver")
  {
    if (action.maneuver.warrior) return warriorScore(self, opponent, action.maneuver, false, distanceST);
    // Direct damage PLUS the extra attack damage from any self-buffs it applies.
    const effects = estimatedEffects(self, opponent, action.maneuver.effects);
    return expectedEffectDamage(effects) + selfOffenseGain(self, effects);
  }
  if (action.kind === "spell")
  {
    // A spell replaces the attack — score it by its own expected damage.
    return expectedOffenseDamage(action.spell.offense);
  }
  if (action.kind === "stanceChange")
  {
    return stanceChangeScore(self, action.stance, (effects) => expectedEffectDamage(effects) + selfOffenseGain(self, effects));
  }
  // "pass" scores 0 so a maneuver with no expected value is declined.
  return 0;
}

export function valueScore(self: CombatantRuntime, opponent: CombatantRuntime, action: Action, distanceST?: number): number
{
  if (action.kind === "attack" || action.kind === "ranged") return basicAttackDamage(self);
  if (action.kind === "maneuver")
  {
    if (action.maneuver.warrior) return warriorScore(self, opponent, action.maneuver, true, distanceST);
    return expectedManeuverValue(self, opponent, estimatedEffects(self, opponent, action.maneuver.effects));
  }
  if (action.kind === "spell")
  {
    return expectedOffenseDamage(action.spell.offense);
  }
  if (action.kind === "stanceChange")
  {
    return stanceChangeScore(self, action.stance, (effects) => expectedManeuverValue(self, opponent, effects));
  }
  return 0;
}

/**
 * Greedy: pick the action with the highest expected DAMAGE. Ignores the value of
 * buffs/control/heal (use `valuePolicy` for that).
 */
export const greedyDamagePolicy: ActionPolicy =
{
  name: "greedyDamage",
  chooseAction(self, opponent, available, context)
  {
    return argmax(self, opponent, available, (actor, target, action) =>
    {
      if (action.kind === "maneuver" && action.maneuver.warrior === "flash" &&
        (context?.kind === "shotReaction" || context?.kind === "reaction"))
      {
        const distance = context.distanceST ?? DISTANCE_ST.normalny;
        return flashOffenseGain(actor, projectStanceManeuver(actor, target, "flash"), target, distance);
      }
      return damageScore(actor, target, action,
        context?.kind === "maneuverChoice" || context?.kind === "beforeAttack" ? context.distanceST : undefined);
    });
  },
};

/** Expected dice damage stopped by Egida on one declared spell. */
function spellAegisValue(defender: CombatantRuntime, attacker: CombatantRuntime, spell: SnapshotSpell, distanceST: number): number
{
  const attackerBuffs = activeBuffProfiles(attacker, "rangedMagic");
  const defenderBuffs = attackDefenseProfiles(defender);
  const test = prepareRangedHitTest(attacker.snapshot, defender.snapshot, {
    distanceST, attackerBuffs, defenderBuffs, offenseOverride: spell.offense,
  });
  const hitChance = rangedHitChance(test);
  if (!hitChance) return 0;

  const offense = effectiveOffense(spell.offense, attackerBuffs);
  const pools = suppressCriticals(attacker) ? stripCritical(offense) : offense;
  const staggered = isStaggered(defender);
  const before = defenseForHit(defender.snapshot, defenderBuffs, staggered);
  const after = defenseForHit(defender.snapshot, attackDefenseProfiles(defender, true), staggered);
  const expectedDamageBefore = expectedOffenseDamage(applyImmunity(pools, before?.immunity ?? 0));
  const expectedDamageAfter = expectedOffenseDamage(applyImmunity(pools, after?.immunity ?? 0));
  return hitChance * Math.max(0, expectedDamageBefore - expectedDamageAfter);
}

/** Preserve historical decisions when reproducing duel-8 fights. */
export const legacyValuePolicy: ActionPolicy =
{
  name: "value",
  chooseAction(self, opponent, available)
  {
    return argmax(self, opponent, available, valueScore);
  },
};

/**
 * Value policy: like greedy, but scores maneuvers by a broader heuristic that
 * also credits buffs (offense/defense gains), debuffs, control (denying the
 * opponent actions), and healing (capped at missing hp) — see policyValue.ts.
 * This is what makes defensive maneuvers and defensive REACTIONS actually fire.
 */
export const valuePolicy: ActionPolicy =
{
  name: "value",
  chooseAction(self, opponent, available, context)
  {
    return argmax(self, opponent, available, (defender, attacker, action) =>
    {
      const window = context?.kind === "shotReaction" ? "shot" : context?.kind === "reaction" ? context.threat.window : undefined;
      if (action.kind === "maneuver" && (action.maneuver.warrior === "antiZeal" || action.maneuver.warrior === "sixthSense" ||
        action.maneuver.warrior === "strikeDeflection" || action.maneuver.warrior === "falseFeint") &&
        (context?.kind === "shotReaction" || context?.kind === "reaction") && context.threat)
      {
        const { projection, diceDefenseGain } = reactionProjection(defender, attacker, context, context.threat.expectedDamage);
        return diceDefenseGain(action.maneuver, projection(defender, context.aegisActive));
      }
      if (action.kind === "maneuver" && (action.maneuver.warrior === "antiCleave" || action.maneuver.warrior === "gloveGuard") &&
        (context?.kind === "shotReaction" || context?.kind === "reaction") && context.threat)
        return expectedBestiaryDefenseGain(defender, attacker, context, action.maneuver.warrior);
      if (action.kind === "maneuver" && action.maneuver.warrior === "flash" &&
        (context?.kind === "shotReaction" || context?.kind === "reaction"))
      {
        const distance = context.distanceST ?? DISTANCE_ST.normalny;
        const raw = context.threat?.expectedDamage ?? basicAttackDamage(attacker);
        const { projection } = reactionProjection(defender, attacker, context, raw);
        const projected = projectStanceManeuver(defender, attacker, "flash");
        const before = projection(defender, context.aegisActive);
        const after = projection(projected, context.aegisActive);
        const offense = flashOffenseGain(defender, projected, attacker, distance);
        return before.hit * before.dealt - after.hit * after.dealt + offense;
      }
      if (window && action.kind === "maneuver" && !reactionDefenseApplies(action.maneuver, window)) return -Infinity;
      if (context?.kind === "shotReaction" && action.kind === "maneuver" && action.maneuver.warrior === "suddenCover"
        && !canCoverChangeShot(defender, attacker, context.distanceST, context.shotManeuver, context.shotGrade)) return -Infinity;
      if (context?.kind === "reaction" && context.magicAttack?.scoreDeclaredSpell && context.magicAttack.spell &&
        action.kind === "maneuver" && action.maneuver.warrior === "devilAegis")
        return context.aegisActive ? 0 : spellAegisValue(defender, attacker, context.magicAttack.spell, context.magicAttack.distanceST);
      const score = valueScore(defender, attacker, action,
        context?.kind === "maneuverChoice" || context?.kind === "beforeAttack" ? context.distanceST : undefined);
      if (context?.kind === "stanceChoice" && action.kind === "stanceChange")
        return score + secondaryStanceAttackBanDelta(defender, attacker, action.stance, context.primary, context.distanceST ?? DISTANCE_ST.normalny);
      return score;
    });
  },
};

/**
 * Scripted: follow a fixed sequence of maneuver names, falling back to a basic
 * attack when the next scripted maneuver is unavailable. Cycles on repeat.
 */
export function scriptedPolicy(sequence: string[]): ActionPolicy
{
  const steps = [...sequence];
  return {
    ...createSequencePolicy(steps),
    forFight: legacy => legacy ? historicalSequence(steps) : createSequencePolicy(steps),
  };
}

/** Through duel-12 the cursor advanced even when another kind of action was offered. */
function historicalSequence(sequence: string[]): ActionPolicy
{
  let step = 0;
  return {
    name: "scripted",
    chooseAction(_self, _opponent, available, context)
    {
      if (sequence.length > 0)
      {
        const wanted = sequence[step % sequence.length]!;
        const match = available.find(a => a.kind === "maneuver" && a.maneuver.name === wanted);
        // Keep the scripted entry until its own window. A declined extra slot consumes no step.
        if (context?.kind === "maneuverChoice" && wanted === context.deferred) return { kind: "pass" };
        if (context?.kind === "beforeMelee" && !match) return { kind: "pass" };
        step++;
        if (match) return match;
      }
      return available.find(a => a.kind === "attack") ?? available[0]!;
    },
  };
}

/** Always throws a basic attack (or the first available action). */
export const basicAttackPolicy: ActionPolicy =
{
  name: "basicAttack",
  chooseAction(_self, _opponent, available)
  {
    return available.find(a => a.kind === "attack") ?? available[0]!;
  },
};
