import { allowedDiceGrades, expectedWeaponDie, type Offense, type WeaponSlot } from "@/domain/characters/combat/Offense";
import { selectDefaultOffense, type CombatantSnapshot } from "./CombatantSnapshot";

const advancedShots = ["jager", "serialShot", "sensibleShot", "masterShot"] as const;
export type AdvancedShot = typeof advancedShots[number];
export type ShotRank = 1 | 2 | 3;
export type ChosenShot = "jager" | "serialShot";
export type AdvancedShotProfile = {
  jagerDieGrades?: Partial<Record<ShotRank, number>>;
  serialShotDieGrades?: Partial<Record<ShotRank, number>>;
  sensibleShotWeapon?: WeaponSlot;
};

export type PlacedShotWeapon = { pool: WeaponSlot; index: number; grade: number; face: number };
export type AdvancedShotReceipt = {
  margin: number;
  hitPenalty?: number;
  phantomDie?: { grade: number; face?: number };
  placedWeapon?: PlacedShotWeapon;
};

export const SENSIBLE_SHOT_MARGIN = 5;

export function isAdvancedShot(marker?: string): marker is AdvancedShot
{
  return advancedShots.some(shot => shot === marker);
}

export function isShotRank(rank: number): rank is ShotRank
{
  return rank === 1 || rank === 2 || rank === 3;
}

export function shotDieGrades(maneuver: ChosenShot, rank: ShotRank): readonly number[]
{
  return maneuver === "jager" ? allowedDiceGrades.slice(0, rank === 2 ? 10 : 15)
    : allowedDiceGrades.slice(1, rank + 1);
}

export function shotDiePenalty(maneuver: ChosenShot, rank: ShotRank, dieGrade: number): number
{
  return maneuver === "jager" ? rank === 1 ? Math.max(0, dieGrade - 2) : dieGrade : dieGrade - 1;
}

export function defaultShotDieGrade(maneuver: ChosenShot, rank: ShotRank): number
{
  return maneuver === "jager" && rank !== 1 ? 1 : 2;
}

export function shotDieChoice(profile: AdvancedShotProfile | undefined, maneuver: ChosenShot, rank: ShotRank)
{
  const choices = maneuver === "jager" ? profile?.jagerDieGrades : profile?.serialShotDieGrades;
  const grade = choices?.[rank] ?? defaultShotDieGrade(maneuver, rank);
  if (!shotDieGrades(maneuver, rank).includes(grade)) return;
  return { grade, hitPenalty: shotDiePenalty(maneuver, rank, grade) };
}

export function canUseAdvancedShot(snapshot: CombatantSnapshot, maneuver: AdvancedShot, rank: number): boolean
{
  if (snapshot.attackKind !== "rangedPhysical" || !selectDefaultOffense(snapshot)) return false;
  if (maneuver === "jager" || maneuver === "serialShot")
    return isShotRank(rank) && !!shotDieChoice(snapshot.advancedShots, maneuver, rank);
  return rank === 1;
}

/** Place the first surviving die of the selected weapon. The default maximizes expected damage. */
export function sensibleWeaponPlacement(offense: Offense, preferred?: WeaponSlot)
{
  let best: { die: PlacedShotWeapon; gain: number } | undefined;
  for (const pool of ["leadingWeapon", "secondaryWeapon"] as const)
  {
    const weapon = offense[pool];
    if (!weapon || weapon.grade <= 0 || weapon.amount <= 0) continue;
    const face = weapon.grade * 2;
    const gain = face + weapon.bonus - expectedWeaponDie(weapon);
    const die: PlacedShotWeapon = { pool, index: 0, grade: weapon.grade, face };
    if (pool === preferred) return { die, gain };
    if (!best || gain > best.gain) best = { die, gain };
  }
  return best;
}
