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
import { prepareDamageDice, rollOffenseWithModifiers } from "@/domain/combat-lab/engine/rollOffense";
import { resolveDamageReduction, type RoundDefense } from "@/domain/combat-lab/engine/damage";
import { effectiveOffense, defenseForHit, effectivePrecision, effectiveReflex } from "@/domain/combat-lab/engine/buffs";
import type { BuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { roll, applyStaggerToOffense, stripCritical } from "@/domain/characters/combat/Offense";
import { applyCriticalDamageReduction } from "@/domain/characters/combat/DefenseResolution";
import type { ReductionBreakdown } from "./resolveAttack";
import { getStatisticTotalTestValue } from "@/domain/characters/statistics/Statistic";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";

export type ShotManeuver = "sureShot" | "steadyShot";

export type ShotTestDetails =
{
  maneuver: ShotManeuver;
  precisionGrade: number;
  precisionBonus: number;
  /** Complete test results, including the precision bonus on each roll. */
  rolls: [number] | [number, number];
};

export type RangedAttackResolution =
{
  hit: boolean;
  attackRoll: number;
  st: number;
  stWithoutCover?: number;
  shotTest?: ShotTestDetails;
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
  shotManeuver?: ShotManeuver;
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
  legacyW16?: boolean;
  warriorDice?: WarriorDiceModifiers;
  /** A flat modifier on this physical hit, applied once before defense. */
  damageDelta?: number;
  temporaryReductionCapacity?: number;
  /** Override the attacker's offense (e.g. a spell's resolved offense) instead of the default weapon. */
  offenseOverride?: Offense;
  /** Attacker's crits are suppressed this attack ("nie można zadać krytyka"). */
  suppressCrit?: boolean;
};

const MISS: RangedAttackResolution = { hit: false, attackRoll: 0, st: 0, raw: 0, reduced: 0, dealt: 0, critical: false };

export function canUseShotManeuver(maneuver: ShotManeuver, precisionGrade: number): boolean
{
  return maneuver === "steadyShot" || precisionGrade > 1;
}

/** Both strategy and resolution evaluate the same test and threshold before rolling. */
export function prepareRangedHitTest(
  attacker: CombatantSnapshot,
  defender: CombatantSnapshot,
  options: Pick<RangedAttackOptions, "distanceST" | "shotReflex" | "shotManeuver" | "attackerBuffs" | "defenderBuffs" | "offenseOverride">,
)
{
  const precision = effectivePrecision(attacker.precision, options.attackerBuffs ?? []);
  const reflex = effectiveReflex(defender.reflex, options.defenderBuffs ?? []);
  const shot = !options.offenseOverride && attacker.attackKind === "rangedPhysical";
  const reflexST = getStatisticTotalTestValue(reflex);
  const cover = shot ? options.shotReflex ?? 0 : 0;
  const shotManeuver = shot && options.shotManeuver && canUseShotManeuver(options.shotManeuver, precision.grade)
    ? options.shotManeuver : undefined;
  const sureBonus = shotManeuver === "sureShot" ? 1 : 0;
  return {
    precisionGrade: precision.grade - sureBonus,
    precisionBonus: getStatisticTotalTestValue(precision) + sureBonus,
    ...(shotManeuver && { shotManeuver }),
    st: Math.max(reflexST + cover, options.distanceST),
    stWithoutCover: Math.max(reflexST, options.distanceST),
    cover,
  };
}

function averageShotTests(first: number, second: number): number
{
  return Math.ceil((first + second) / 2);
}

export function rangedHitChance(test: ReturnType<typeof prepareRangedHitTest>, st = test.st): number
{
  const { precisionGrade, precisionBonus, shotManeuver } = test;
  const faces = Math.max(1, precisionGrade * 2);
  if (shotManeuver !== "steadyShot")
    return Math.max(0, Math.min(faces, faces - Math.floor(st - precisionBonus))) / faces;

  let hits = 0;
  for (let first = 1; first <= faces; first++)
  {
    for (let second = 1; second <= faces; second++)
    {
      if (averageShotTests(first + precisionBonus, second + precisionBonus) > st) hits++;
    }
  }
  return hits / (faces * faces);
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

  const { precisionGrade, precisionBonus, st, stWithoutCover, cover, shotManeuver } = prepareRangedHitTest(attacker, defender, options);
  const first = roll(precisionGrade, random) + precisionBonus;
  const second = shotManeuver === "steadyShot" ? roll(precisionGrade, random) + precisionBonus : undefined;
  const attackRoll = second === undefined ? first : averageShotTests(first, second);
  const shotTest: ShotTestDetails | undefined = shotManeuver && {
    maneuver: shotManeuver, precisionGrade, precisionBonus, rolls: second === undefined ? [first] : [first, second],
  };
  const test = { attackRoll, st, ...(cover && { stWithoutCover }), ...(shotTest && { shotTest }) };

  if (attackRoll <= st)
  {
    return { ...MISS, ...test };
  }

  const buffedOffense = effectiveOffense(baseOffense, options.attackerBuffs ?? []);
  const physical = !options.offenseOverride && attacker.attackKind !== "rangedMagic";
  const offense = physical && options.attackerStaggered ? applyStaggerToOffense(buffedOffense)
    : options.suppressCrit ? stripCritical(buffedOffense) : buffedOffense;
  const defense = defenseForHit(defender, options.defenderBuffs ?? [], !!options.defenderStaggered, options.disabledGuards);
  const { offense: rolledOffense, removedDice, survivors } = prepareDamageDice(
    offense, defense?.immunity ?? 0, options.rollMods ?? [], false, options.legacyW16,
  );
  const warriorDice = options.warriorDice?.sureBlow ? { ...options.warriorDice, sureBlow: undefined } : options.warriorDice;
  const rolled = rollOffenseWithModifiers(rolledOffense, random, survivors, [], undefined, physical ? warriorDice : undefined);
  const raw = physical && options.damageDelta ? Math.max(0, rolled.total + options.damageDelta) : rolled.total;
  const afterCritical = applyCriticalDamageReduction(raw, rolled.criticalBonus, defender.criticalReduction ?? 0);
  const { dealt, resistance, reduction, temporaryReduction } = resolveDamageReduction(
    afterCritical, defense, options.category, options.defenseSpent, options.temporaryReductionCapacity,
  );

  return {
    hit: true,
    ...test,
    raw,
    reduced: raw - dealt,
    ...(rolled.warriorDice && { warriorDice: rolled.warriorDice }),
    dealt,
    critical: rolled.critical,
    breakdown: { resistance, reduction, immunityDice: removedDice,
      ...(afterCritical < raw && { criticalReduction: raw - afterCritical }),
      ...(temporaryReduction && { temporaryReduction }) },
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
