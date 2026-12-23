/**
 * Resolve a RANGED attack (łuk/kusza or magia dystansowa). Unlike melee, ranged
 * has a to-hit test (rulebook, "Ataki dystansowe"):
 *
 *   test precyzji atakującego  vs  max(refleks obrońcy, ST odległości)
 *   trafienie, gdy wynik testu jest o co najmniej 1 większy od ST.
 *
 * On a hit the target takes:
 *   - "bezpośrednie" for physical ranged (skips dodge/parry/block),
 *   - "blokowane" for magic ranged (skips dodge/parry, block still applies).
 *
 * Distance ST comes from the rulebook table (Blisko 3 / Normalny 5 / Daleki 8 /
 * Skraj 12); it is passed in (Scenario Builder will own real positioning).
 * Randomness is injected. Only damage on a hit can spend the optional round ledger.
 */

import type { WarriorDiceDetails, WarriorDiceModifiers } from "./warriorDice";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { FocusContribution } from "@/domain/characters/combat/warriorPerks";
import { focusContribution, selectDefaultOffense } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { Offense } from "@/domain/characters/combat/Offense";
import type { DamageType, RollModifierEffect } from "@/domain/combat-lab/effects/Effect";
import { applyImmunityWithCount, rollOffenseWithModifiers } from "@/domain/combat-lab/engine/rollOffense";
import { resolveDamageReduction, type RoundDefense } from "@/domain/combat-lab/engine/damage";
import { effectiveOffense, defenseForHit, effectivePrecision, effectiveReflex } from "@/domain/combat-lab/engine/buffs";
import type { BuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { roll, applyStaggerToOffense, stripCritical } from "@/domain/characters/combat/Offense";
import { applyCriticalDamageReduction } from "@/domain/characters/combat/DefenseResolution";
import type { ReductionBreakdown } from "./resolveAttack";
import { getStatisticTotalTestValue } from "@/domain/characters/statistics/Statistic";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";

export type RangedAttackResolution =
{
  hit: boolean;
  attackRoll: number;
  st: number;
  stWithoutCover?: number;
  raw: number;
  reduced: number;
  dealt: number;
  critical: boolean;
  weaponFocus?: FocusContribution;
  warriorDice?: WarriorDiceDetails;
  breakdown?: ReductionBreakdown;
};

export type RangedAttackOptions =
{
  /** ST of the shooting distance (rulebook: Blisko 3 / Normalny 5 / …). */
  distanceST: number;
  /** Damage category on hit. */
  category: DamageType;
  shotReflex?: number;
  /** Attacker staggered → one fewer weapon die. */
  attackerStaggered?: boolean;
  defenderStaggered?: boolean;
  disabledGuards?: boolean;
  /** Active buff/debuff profiles on the attacker / defender. */
  attackerBuffs?: BuffProfile[];
  defenderBuffs?: BuffProfile[];
  /** Optional ledger shared by all damage sources against this defender this round. */
  defenseSpent?: RoundDefense;
  /** Roll modifiers (T2b) applied to the DAMAGE roll on a hit. */
  rollMods?: RollModifierEffect[];
  warriorDice?: WarriorDiceModifiers;
  /** A flat modifier on this physical hit, applied once before defense. */
  damageDelta?: number;
  /** Override the attacker's offense (e.g. a spell's resolved offense) instead of the default weapon. */
  offenseOverride?: Offense;
  /** Attacker's crits are suppressed this attack ("nie można zadać krytyka"). */
  suppressCrit?: boolean;
};

const MISS: RangedAttackResolution = { hit: false, attackRoll: 0, st: 0, raw: 0, reduced: 0, dealt: 0, critical: false };

/** Both strategy and resolution evaluate the same threshold before rolling. */
export function prepareRangedHitTest(
  attacker: CombatantSnapshot,
  defender: CombatantSnapshot,
  options: Pick<RangedAttackOptions, "distanceST" | "shotReflex" | "attackerBuffs" | "defenderBuffs" | "offenseOverride">,
)
{
  const precision = effectivePrecision(attacker.precision, options.attackerBuffs ?? []);
  const reflex = effectiveReflex(defender.reflex, options.defenderBuffs ?? []);
  const shot = !options.offenseOverride && attacker.attackKind === "rangedPhysical";
  const reflexST = getStatisticTotalTestValue(reflex);
  const cover = shot ? options.shotReflex ?? 0 : 0;
  return {
    precisionGrade: precision.grade,
    precisionBonus: getStatisticTotalTestValue(precision),
    st: Math.max(reflexST + cover, options.distanceST),
    stWithoutCover: Math.max(reflexST, options.distanceST),
    cover,
  };
}

export function resolveRangedAttack(
  attacker: CombatantSnapshot,
  defender: CombatantSnapshot,
  random: RandomSource,
  options: RangedAttackOptions,
): RangedAttackResolution
{
  const baseOffense = options.offenseOverride ?? selectDefaultOffense(attacker);
  if (!baseOffense) return { ...MISS };

  const { precisionGrade, precisionBonus, st, stWithoutCover, cover } = prepareRangedHitTest(attacker, defender, options);
  const attackRoll = roll(precisionGrade, random) + precisionBonus;
  const test = { attackRoll, st, ...(cover && { stWithoutCover }) };

  if (attackRoll <= st)
  {
    return { ...MISS, ...test };
  }

  const buffedOffense = effectiveOffense(baseOffense, options.attackerBuffs ?? []);
  const physical = !options.offenseOverride && attacker.attackKind !== "rangedMagic";
  const offense = physical && options.attackerStaggered ? applyStaggerToOffense(buffedOffense)
    : options.suppressCrit ? stripCritical(buffedOffense) : buffedOffense;
  const defense = defenseForHit(defender, options.defenderBuffs ?? [], !!options.defenderStaggered, options.disabledGuards);
  const { offense: rolledOffense, removedDice } = applyImmunityWithCount(offense, defense?.immunity ?? 0);
  const rolled = rollOffenseWithModifiers(rolledOffense, random, options.rollMods ?? [], [], undefined,
    physical ? options.warriorDice : undefined);
  const raw = physical && options.damageDelta ? Math.max(0, rolled.total + options.damageDelta) : rolled.total;
  const afterCritical = applyCriticalDamageReduction(raw, rolled.criticalBonus, defender.criticalReduction ?? 0);
  const { dealt, resistance, reduction } = resolveDamageReduction(afterCritical, defense, options.category, options.defenseSpent);

  return {
    hit: true,
    ...test,
    raw,
    reduced: raw - dealt,
    ...(rolled.warriorDice && { warriorDice: rolled.warriorDice }),
    dealt,
    critical: rolled.critical,
    breakdown: { resistance, reduction, immunityDice: removedDice,
      ...(afterCritical < raw && { criticalReduction: raw - afterCritical }) },
    weaponFocus: options.offenseOverride ? undefined : focusContribution(attacker, baseOffense.id, rolled.weaponDice),
  };
}

/** Damage category implied by a ranged attack kind. */
export function rangedCategory(kind: "rangedPhysical" | "rangedMagic"): DamageType
{
  return kind === "rangedPhysical" ? "bezpośrednie" : "blokowane";
}

/** Standard rulebook distance STs, for callers/UI. */
export const DISTANCE_ST = {
  blisko: 3,
  normalny: 5,
  daleki: 8,
  skraj: 12,
} as const;
