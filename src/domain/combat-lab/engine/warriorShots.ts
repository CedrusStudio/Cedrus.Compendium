import type { BuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { applyStatisticBuff } from "@/domain/characters/buffs/applyBuffProfile";
import { applyStaggerToOffense, damageDieGradeForMargin, expectedDie, stripCritical, type Offense } from "@/domain/characters/combat/Offense";
import { getStatisticTotalTestValue } from "@/domain/characters/statistics/Statistic";
import {
  canUseAdvancedShot, isAdvancedShot, isShotRank, sensibleWeaponPlacement, shotDieChoice,
  SENSIBLE_SHOT_MARGIN, type AdvancedShot, type AdvancedShotReceipt,
} from "./advancedShots";
import { effectivePrecision, effectiveReflex } from "./buffs";
import type { CombatantSnapshot } from "./CombatantSnapshot";
import type { RollModifierEffect } from "../effects/Effect";
import { expectedOffenseDamage } from "./ai/expectedDamage";
import { applyImmunity, prepareDamageDice } from "./rollOffense";
import { modifyWeaponDice } from "./warriorDice";

export { modifyWeaponDice as modifyShotWeapons } from "./warriorDice";

type ShotModifiers = {
  precisionBonus?: number;
  precisionGradeBonus?: number;
  weaponGradeBonus?: number;
  criticalPowerBonus?: number;
  criticalRangeBonus?: number;
  marginCap?: number;
  halfDexterity?: true;
};

/** One-shot modifiers by catalog rank, starting at rank I. */
const shotRanks = {
  piercingShot: [{ marginCap: 3 }, { marginCap: 6 }, { marginCap: 9 }],
  preciseShot: [{ precisionBonus: 1 }],
  excellentShot: [{ precisionGradeBonus: 1 }],
  aimedShot: [{ criticalRangeBonus: 1 }, { criticalRangeBonus: 2 }],
  criticalArrow: [{ criticalPowerBonus: 1 }, { criticalPowerBonus: 2 }, { criticalPowerBonus: 3 }],
  seasonedArcher: [
    { criticalPowerBonus: 1, criticalRangeBonus: 1 },
    { criticalPowerBonus: 1, criticalRangeBonus: 1 },
    { criticalPowerBonus: 2, criticalRangeBonus: 1 },
    { criticalPowerBonus: 2, criticalRangeBonus: 2 },
  ],
  scatterShot: [{ precisionBonus: -2, precisionGradeBonus: 2 }],
  veteranShot: [{ weaponGradeBonus: 1, criticalRangeBonus: 1 }],
  longDraw: [{ halfDexterity: true }],
} satisfies Record<string, readonly ShotModifiers[]>;

export type WarriorShot = keyof typeof shotRanks | AdvancedShot;
export type ShotManeuver = "sureShot" | "steadyShot" | WarriorShot;

export type WarriorShotDetails = {
  maneuver: WarriorShot;
  grade: number;
  damageBonus?: number;
  weaponGradeBonus?: number;
  criticalPowerBonus?: number;
  criticalRangeBonus?: number;
  advanced?: AdvancedShotReceipt;
};

export function isWarriorShot(marker?: string): marker is WarriorShot
{
  return isAdvancedShot(marker) || (marker !== undefined && Object.hasOwn(shotRanks, marker));
}

export function canUseShotManeuver(
  maneuver: ShotManeuver, precisionGrade: number, shotGrade = 1, attacker?: CombatantSnapshot,
): boolean
{
  if (maneuver === "sureShot") return precisionGrade > 1;
  if (isAdvancedShot(maneuver)) return !!attacker && canUseAdvancedShot(attacker, maneuver, shotGrade);
  return maneuver === "steadyShot" || !!shotRanks[maneuver]?.[shotGrade - 1];
}

export type RangedHitTestOptions = {
  /** ST of the shooting distance (rulebook: Blisko 3 / Normalny 5 / …). */
  distanceST: number;
  shotReflex?: number;
  shotManeuver?: ShotManeuver;
  shotGrade?: number;
  attackerBuffs?: BuffProfile[];
  defenderBuffs?: BuffProfile[];
  /** A spell's offense is outside weapon shot maneuvers. */
  offenseOverride?: Offense;
};

/** Both strategy and resolution evaluate the same test and threshold before rolling. */
export function prepareRangedHitTest(attacker: CombatantSnapshot, defender: CombatantSnapshot, options: RangedHitTestOptions)
{
  const precision = effectivePrecision(attacker.precision, options.attackerBuffs ?? []);
  const reflex = effectiveReflex(defender.reflex, options.defenderBuffs ?? []);
  const physicalShot = !options.offenseOverride && attacker.attackKind === "rangedPhysical";
  const reflexST = getStatisticTotalTestValue(reflex);
  const cover = physicalShot ? options.shotReflex ?? 0 : 0;
  const shotGrade = options.shotGrade ?? 1;
  const shotManeuver = physicalShot && options.shotManeuver && canUseShotManeuver(options.shotManeuver, precision.grade, shotGrade, attacker)
    ? options.shotManeuver : undefined;
  const warriorShot = isWarriorShot(shotManeuver) ? { maneuver: shotManeuver, grade: shotGrade } : undefined;
  const modifiers: ShotModifiers | undefined = warriorShot && !isAdvancedShot(warriorShot.maneuver)
    ? shotRanks[warriorShot.maneuver][shotGrade - 1] : undefined;
  const chosenDie = (shotManeuver === "jager" || shotManeuver === "serialShot") && isShotRank(shotGrade)
    ? shotDieChoice(attacker.advancedShots, shotManeuver, shotGrade) : undefined;
  const sureBonus = shotManeuver === "sureShot" ? 1 : 0;

  return {
    precisionGrade: precision.grade - sureBonus + (modifiers?.precisionGradeBonus ?? 0),
    precisionBonus: getStatisticTotalTestValue(precision) + sureBonus + (modifiers?.precisionBonus ?? 0) - (chosenDie?.hitPenalty ?? 0),
    ...(shotManeuver && { shotManeuver }),
    ...(warriorShot && { warriorShot, modifiers }),
    ...(chosenDie && { chosenDie }),
    st: Math.max(reflexST + cover, options.distanceST),
    stWithoutCover: Math.max(reflexST, options.distanceST),
    cover,
  };
}

export function averageShotTests(first: number, second: number): number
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

export function shotDamageBonus(
  modifiers: ShotModifiers | undefined, margin: number, attacker: CombatantSnapshot, buffs: BuffProfile[],
): number
{
  if (margin <= 0) return 0;
  if (modifiers?.marginCap) return Math.min(margin, modifiers.marginCap);
  if (modifiers?.halfDexterity)
  {
    const dexterity = buffs.reduce(
      (current, buff) => applyStatisticBuff(current, buff.characteristics.dexterity), attacker.skills.characteristics.dexterity,
    );
    return Math.floor((dexterity.value + dexterity.bonus) / 2);
  }
  return 0;
}

type ShotScoreOptions = RangedHitTestOptions & {
  immunity?: number;
  attackerStaggered?: boolean;
  suppressCrit?: boolean;
  damageDelta?: number;
  rollMods?: RollModifierEffect[];
  legacyW16?: boolean;
};

/** Gain in pre-reaction expected damage relative to a basic shot. */
export function expectedWarriorShotGain(
  attacker: CombatantSnapshot, defender: CombatantSnapshot, offense: Offense, options: ShotScoreOptions,
): number
{
  const test = prepareRangedHitTest(attacker, defender, options);
  if (!test.warriorShot) return 0;
  const basic = prepareRangedHitTest(attacker, defender, { ...options, shotManeuver: undefined });
  const buffs = options.attackerBuffs ?? [];

  function adjustOffense(pools: Offense): Offense
  {
    return options.attackerStaggered ? applyStaggerToOffense(pools) : options.suppressCrit ? stripCritical(pools) : pools;
  }

  const damageDelta = options.damageDelta ?? 0;
  const immunity = options.immunity ?? 0;
  if (isAdvancedShot(test.shotManeuver))
  {
    const { offense: pools, survivors } = prepareDamageDice(adjustOffense(offense), immunity, options.rollMods ?? [], false, options.legacyW16);
    const addedDamage = survivors.reduce((total, mod) => total + (mod.modifier === "extraDie" ? expectedDie(Math.max(1, mod.grade ?? 3)) : 0), 0);
    const damageOnHit = expectedOffenseDamage(pools) + addedDamage + damageDelta;
    const placement = test.shotManeuver === "sensibleShot"
      ? sensibleWeaponPlacement(pools, attacker.advancedShots?.sensibleShotWeapon) : undefined;
    const basicDamage = rangedHitChance(basic) * Math.max(0, damageOnHit);
    return expectedAdvancedShotDamage(test, damageOnHit, test.st, placement?.gain) - basicDamage;
  }

  function expectedDamage(pools: Offense): number
  {
    return expectedOffenseDamage(applyImmunity(adjustOffense(pools), immunity)) + damageDelta;
  }
  const basicDamage = rangedHitChance(basic) * Math.max(0, expectedDamage(offense));
  const damageOnHit = expectedDamage(modifyWeaponDice(offense, test.modifiers));
  if (!test.modifiers?.marginCap)
  {
    const bonus = shotDamageBonus(test.modifiers, 1, attacker, buffs);
    return rangedHitChance(test) * Math.max(0, damageOnHit + bonus) - basicDamage;
  }

  return expectedPiercingDamage(test, damageOnHit, test.st) - basicDamage;
}

/** Estimated damage added to a hit before defense. */
export function expectedShotBonusOnHit(
  test: ReturnType<typeof prepareRangedHitTest>, attacker: CombatantSnapshot, buffs: BuffProfile[], hitChance: number,
  offense?: Offense,
): number
{
  if (hitChance <= 0) return 0;
  if (isAdvancedShot(test.shotManeuver))
  {
    const placement = offense && test.shotManeuver === "sensibleShot"
      ? sensibleWeaponPlacement(offense, attacker.advancedShots?.sensibleShotWeapon) : undefined;
    return expectedAdvancedShotDamage(test, 0, test.st, placement?.gain, false) / hitChance;
  }
  if (test.modifiers?.marginCap) return expectedPiercingBonus(test) / hitChance;
  return shotDamageBonus(test.modifiers, 1, attacker, buffs);
}

export function expectedAdvancedShotDamage(
  test: ReturnType<typeof prepareRangedHitTest>, damageOnHit: number, st: number, placementGain = 0, clamp = true,
): number
{
  const faces = Math.max(1, test.precisionGrade * 2);
  let total = 0;
  for (let face = 1; face <= faces; face++)
  {
    const margin = face + test.precisionBonus - st;
    if (margin <= 0) continue;
    const addition = test.chosenDie ? expectedDie(test.chosenDie.grade)
      : test.shotManeuver === "masterShot" ? expectedDie(damageDieGradeForMargin(margin))
      : test.shotManeuver === "sensibleShot" && margin >= SENSIBLE_SHOT_MARGIN ? placementGain : 0;
    const damage = damageOnHit + addition;
    total += clamp ? Math.max(0, damage) : damage;
  }
  return total / faces;
}

/** Unconditional expected damage from accuracy margin, used to value cover. */
export function expectedPiercingBonus(test: ReturnType<typeof prepareRangedHitTest>, st = test.st): number
{
  return expectedPiercingDamage(test, 0, st);
}

function expectedPiercingDamage(test: ReturnType<typeof prepareRangedHitTest>, damageOnHit: number, st: number): number
{
  const cap = test.modifiers?.marginCap;
  if (!cap) return 0;
  const faces = Math.max(1, test.precisionGrade * 2);
  let total = 0;
  for (let face = 1; face <= faces; face++)
  {
    const margin = face + test.precisionBonus - st;
    if (margin > 0) total += Math.max(0, damageOnHit + Math.min(margin, cap));
  }
  return total / faces;
}
