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

import { duelDefenseReceipt, type DuelDefenseModifiers, type DuelDefenseReceipt } from "./duelDefense";
import type { WarriorDiceDetails, WarriorDiceModifiers } from "./warriorDice";
import { suppressAssassinCriticals, type AssassinAttackModifiers, type AssassinDiceReceipt } from "./assassinDice";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { FocusContribution } from "@/domain/characters/combat/warriorPerks";
import { focusContribution, selectDefaultOffense } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { DamageType, RollModifierEffect } from "@/domain/combat-lab/effects/Effect";
import { assassinDiceReceipt, prepareDamageDice, rollOffenseWithModifiers } from "@/domain/combat-lab/engine/rollOffense";
import { resolveDamageReduction, type RoundDefense } from "@/domain/combat-lab/engine/damage";
import { effectiveOffense, defenseForHit } from "@/domain/combat-lab/engine/buffs";
import { roll, applyStaggerToOffense, damageDieGradeForMargin, stripCritical } from "@/domain/characters/combat/Offense";
import { applyCriticalDamageReduction } from "@/domain/characters/combat/DefenseResolution";
import type { ReductionBreakdown } from "./resolveAttack";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";
import { SNAKE_MOVE_CRITICAL, withSnakeMove } from "./snakeMove";
import { isAdvancedShot, sensibleWeaponPlacement, SENSIBLE_SHOT_MARGIN } from "./advancedShots";
import {
  resolveAntiCleave, selectDevilDamageDie, type AntiCleaveReceipt, type DevilDamageReceipt,
} from "./bestiaryDamage";

import {
  averageShotTests, modifyShotWeapons, prepareRangedHitTest, shotDamageBonus,
  type RangedHitTestOptions, type ShotManeuver, type WarriorShotDetails,
} from "./warriorShots";

export { canUseShotManeuver, prepareRangedHitTest, rangedHitChance, type ShotManeuver } from "./warriorShots";

export type ShotTestDetails =
{
  maneuver: ShotManeuver;
  precisionGrade: number;
  precisionBonus: number;
  /** Complete test results, including the precision bonus on each roll. */
  rolls: [number] | [number, number];
};

export type RangedAttackResolution = DuelDefenseReceipt &
{
  hit: boolean;
  attackRoll: number;
  st: number;
  stWithoutCover?: number;
  shotTest?: ShotTestDetails;
  warriorShot?: WarriorShotDetails;
  raw: number;
  reduced: number;
  dealt: number;
  critical: boolean;
  weaponFocus?: FocusContribution;
  warriorDice?: WarriorDiceDetails;
  assassinDice?: AssassinDiceReceipt;
  snakeMove?: typeof SNAKE_MOVE_CRITICAL;
  devilPunishment?: DevilDamageReceipt;
  antiCleave?: AntiCleaveReceipt;
  breakdown?: ReductionBreakdown;
};

export type RangedAttackOptions = DuelDefenseModifiers & RangedHitTestOptions &
{
  /** Damage category on hit. */
  category: DamageType;
  /** Attacker staggered → one fewer weapon die. */
  attackerStaggered?: boolean;
  defenderStaggered?: boolean;
  disabledGuards?: boolean;
  /** Optional ledger shared by all damage sources against this defender this round. */
  defenseSpent?: RoundDefense;
  /** Roll modifiers (T2b) applied to the DAMAGE roll on a hit. */
  rollMods?: RollModifierEffect[];
  legacyW16?: boolean;
  warriorDice?: WarriorDiceModifiers;
  snakeMove?: boolean;
  assassinDice?: AssassinAttackModifiers;
  devilPunishment?: boolean;
  antiCleaveId?: string;
  /** A flat modifier on this physical hit, applied once before defense. */
  damageDelta?: number;
  temporaryReductionCapacity?: number;
  /** Attacker's crits are suppressed this attack ("nie można zadać krytyka"). */
  suppressCrit?: boolean;
};

const MISS: RangedAttackResolution = { hit: false, attackRoll: 0, st: 0, raw: 0, reduced: 0, dealt: 0, critical: false };

export function resolveRangedAttack(
  attacker: CombatantSnapshot,
  defender: CombatantSnapshot,
  random: RandomSource,
  options: RangedAttackOptions,
): RangedAttackResolution
{
  const baseOffense = options.offenseOverride ?? selectDefaultOffense(attacker);
  if (!baseOffense) return { ...MISS };

  const { precisionGrade, precisionBonus, st, stWithoutCover, cover, shotManeuver, warriorShot, modifiers, chosenDie } =
    prepareRangedHitTest(attacker, defender, options);
  const first = roll(precisionGrade, random) + precisionBonus;
  const second = shotManeuver === "steadyShot" ? roll(precisionGrade, random) + precisionBonus : undefined;
  const attackRoll = second === undefined ? first : averageShotTests(first, second);
  const shotTest: ShotTestDetails | undefined = shotManeuver && {
    maneuver: shotManeuver, precisionGrade, precisionBonus, rolls: second === undefined ? [first] : [first, second],
  };
  const test = { attackRoll, st, ...(cover && { stWithoutCover }), ...(shotTest && { shotTest }) };
  const margin = attackRoll - st;
  const advanced = isAdvancedShot(shotManeuver) ? {
    margin,
    ...(chosenDie && { hitPenalty: chosenDie.hitPenalty, phantomDie: { grade: chosenDie.grade } }),
  } : undefined;

  if (margin <= 0)
  {
    return { ...MISS, ...test, ...(advanced && warriorShot && { warriorShot: { ...warriorShot, advanced } }) };
  }

  const attackerBuffs = options.attackerBuffs ?? [];
  const physical = !options.offenseOverride && attacker.attackKind !== "rangedMagic";
  const snakeMove = physical && attacker.attackKind === "rangedPhysical" && options.snakeMove
    && !options.attackerStaggered && !options.suppressCrit;
  const shotOffense = modifyShotWeapons(effectiveOffense(baseOffense, attackerBuffs), modifiers);
  const buffedOffense = snakeMove ? withSnakeMove(shotOffense) : shotOffense;
  const ready = physical && options.attackerStaggered ? applyStaggerToOffense(buffedOffense)
    : options.suppressCrit ? stripCritical(buffedOffense) : buffedOffense;
  const defense = defenseForHit(defender, options.defenderBuffs ?? [], !!options.defenderStaggered, options.disabledGuards);
  const devilDie = physical && options.devilPunishment ? selectDevilDamageDie(ready, attacker.devilPool) : undefined;
  const assassinModifiers = options.attackerStaggered || options.suppressCrit ? suppressAssassinCriticals(options.assassinDice) : options.assassinDice;
  const { offense: rolledOffense, removedDice, survivors, grantedDie, deflectedWeapon, assassinDice, assassinRolls } = prepareDamageDice(
    ready, defense?.immunity ?? 0, options.rollMods ?? [], false, options.legacyW16, devilDie,
    false, undefined, physical && options.deflected ? { preferred: attacker.deflectedWeapon } : undefined,
    physical ? assassinModifiers : undefined,
  );
  const phantomShotDieGrade = chosenDie?.grade ?? (shotManeuver === "masterShot" ? damageDieGradeForMargin(margin) : undefined);
  const placedShotWeapon = shotManeuver === "sensibleShot" && margin >= SENSIBLE_SHOT_MARGIN
    ? sensibleWeaponPlacement(rolledOffense, attacker.advancedShots?.sensibleShotWeapon)?.die : undefined;
  const warriorDice = advanced
    ? { ...options.warriorDice, sureBlow: undefined, phantomShotDieGrade, placedShotWeapon }
    : options.warriorDice?.sureBlow ? { ...options.warriorDice, sureBlow: undefined } : options.warriorDice;
  const rolled = rollOffenseWithModifiers(
    rolledOffense, random, survivors, [], undefined, physical ? { ...warriorDice, ...assassinRolls } : undefined,
    undefined, false, grantedDie,
  );
  const damageBonus = shotDamageBonus(modifiers, margin, attacker, attackerBuffs);
  const damageDelta = (options.damageDelta ?? 0) + damageBonus;
  const raw = physical && damageDelta ? Math.max(0, rolled.total + damageDelta) : rolled.total;
  const weaponAdjustments = rolled.weaponDice > 0;
  const criticalAdjustments = weaponAdjustments && !options.attackerStaggered && !options.suppressCrit;
  const shotDetails: WarriorShotDetails | undefined = warriorShot && {
    ...warriorShot,
    ...(advanced && { advanced: {
      ...advanced,
      ...(phantomShotDieGrade && { phantomDie: { grade: phantomShotDieGrade, face: rolled.phantomShotDieFace } }),
      ...(placedShotWeapon && { placedWeapon: placedShotWeapon }),
    } }),
    ...(damageBonus && { damageBonus }),
    ...(weaponAdjustments && modifiers?.weaponGradeBonus && { weaponGradeBonus: modifiers.weaponGradeBonus }),
    ...(criticalAdjustments && modifiers?.criticalPowerBonus && { criticalPowerBonus: modifiers.criticalPowerBonus }),
    ...(criticalAdjustments && modifiers?.criticalRangeBonus && { criticalRangeBonus: modifiers.criticalRangeBonus }),
  };
  const antiCleave = resolveAntiCleave(raw, options.category, options.antiCleaveId);
  const beforeCritical = raw - (antiCleave?.reduction ?? 0);
  const afterCritical = applyCriticalDamageReduction(beforeCritical, rolled.criticalBonus, defender.criticalReduction ?? 0);
  const { dealt, resistance, reduction, temporaryReduction } = resolveDamageReduction(
    afterCritical, defense, options.category, options.defenseSpent,
    (options.temporaryReductionCapacity ?? 0) + (options.antiZeal ? rolled.rolledDice : 0),
  );

  return {
    hit: true,
    ...test,
    raw,
    reduced: raw - dealt,
    ...(devilDie && { devilPunishment: {
      ...devilDie,
      ...(rolled.devilDamageRoll !== undefined && { roll: rolled.devilDamageRoll }),
    } }),
    ...(antiCleave && { antiCleave }),
    ...duelDefenseReceipt(deflectedWeapon, options.antiZeal, rolled.rolledDice, temporaryReduction, options.temporaryReductionCapacity),
    ...(rolled.warriorDice && { warriorDice: rolled.warriorDice }),
    ...assassinDiceReceipt(rolled, assassinDice),
    ...(snakeMove && weaponAdjustments && { snakeMove: SNAKE_MOVE_CRITICAL }),
    ...(shotDetails && { warriorShot: shotDetails }),
    dealt,
    critical: rolled.critical,
    breakdown: { resistance, reduction, immunityDice: removedDice,
      ...(afterCritical < beforeCritical && { criticalReduction: beforeCritical - afterCritical }),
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
