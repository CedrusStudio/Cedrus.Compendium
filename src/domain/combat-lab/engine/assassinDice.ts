import { calculateCriticalDamage, type Critical, type DamageOffense, type Offense, type WeaponOffense, type WeaponSlot } from "@/domain/characters/combat/Offense";
import type { RollModifierEffect } from "../effects/Effect";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import type { AssassinPreferences } from "./assassinPreferences";

export type AssassinDamagePool = "damageBonus" | "additionalDamageBonus";

const weapons: readonly WeaponSlot[] = ["leadingWeapon", "secondaryWeapon"];
const damagePools: readonly AssassinDamagePool[] = ["damageBonus", "additionalDamageBonus"];

function hasDie(pool: DamageOffense | undefined): pool is DamageOffense
{
  return !!pool && pool.amount > 0 && pool.grade > 0;
}

export function assassinWeaponSources(offense: Offense): WeaponSlot[]
{
  return weapons.filter(slot => hasDie(offense[slot]));
}

export function assassinDamageSources(offense: Offense, phantom?: boolean): AssassinDamagePool[]
{
  return damagePools.filter(slot =>
  {
    const pool = offense[slot];
    return hasDie(pool) && (phantom === undefined || pool.isPhantom === phantom);
  });
}

/** Respect an explicit choice of pool; use profile order only for automatic selection. */
export function selectAssassinSource<T extends string>(sources: readonly T[], preferred?: T): T | undefined
{
  return preferred === undefined ? sources[0] : sources.find(source => source === preferred);
}

export type CriticalChange = {
  weapon: WeaponSlot;
  before: WeaponOffense["critical"];
  after: WeaponOffense["critical"];
};

export type CriticalImpact = { gained: number; lost: number };

/** Use the final faces and compare critical damage on the same eligible dice. */
export function criticalImpact(changes: readonly CriticalChange[], rolls: readonly { weapon: WeaponSlot; grade: number; face: number }[]): CriticalImpact
{
  const impact = { gained: 0, lost: 0 };
  for (const { weapon, grade, face } of rolls)
  {
    const change = changes.find(entry => entry.weapon === weapon);
    if (!change) continue;
    const before = calculateCriticalDamage({ grade, critical: change.before }, face);
    const after = calculateCriticalDamage({ grade, critical: change.after }, face);
    impact.gained += Math.max(0, after - before);
    impact.lost += Math.max(0, before - after);
  }
  return impact;
}

export function allInBonus(rank: number): number | undefined
{
  switch (rank)
  {
    case 1: return 3;
    case 2: return 5;
    case 3: return 7;
  }
}

export function applyAssassinCriticals(offense: Offense, allInRank?: number, criticalPowerOverride?: number)
{
  const bonus = allInBonus(allInRank ?? 0);
  const changes: CriticalChange[] = [];
  if (bonus === undefined && criticalPowerOverride === undefined) return { offense, changes };

  const prepared = { ...offense };
  for (const weapon of assassinWeaponSources(offense))
  {
    const pool = offense[weapon]!;
    const before = pool.critical;
    const power = criticalPowerOverride ?? before.power;
    const after = bonus === undefined ? { ...before, power } : { power: power + before.range + bonus, range: 0 };
    prepared[weapon] = { ...pool, critical: after };
    changes.push({ weapon, before, after });
  }
  return { offense: prepared, changes };
}

export type AssassinAttackModifiers = {
  allInRank?: number;
  criticalPowerOverride?: number;
  weakPoint?: boolean;
  throatCut?: { weapon?: WeaponSlot; pool?: AssassinDamagePool };
  assassinMove?: { weapon?: WeaponSlot; pool?: AssassinDamagePool };
  sixthSense?: { pool?: AssassinDamagePool };
};

export function isAssassinAttack(marker: ManeuverDefinition["warrior"]): boolean
{
  return marker === "throatCut" || marker === "assassinMove" || marker === "deadlyPrecision" ||
    marker === "allIn" || marker === "weakPoint";
}

export function assassinAttackModifiers(
  maneuver: ManeuverDefinition | undefined, preferences: AssassinPreferences | undefined, criticalPowerOverride?: number,
): AssassinAttackModifiers | undefined
{
  switch (maneuver?.warrior)
  {
    case "allIn": return { allInRank: maneuver.grade };
    case "deadlyPrecision": return criticalPowerOverride === undefined ? undefined : { criticalPowerOverride };
    case "weakPoint": return { weakPoint: true };
    case "throatCut": return { throatCut: { weapon: preferences?.weapon, pool: preferences?.throatCutPool } };
    case "assassinMove": return { assassinMove: { weapon: preferences?.weapon, pool: preferences?.assassinMovePool } };
  }
}

/** Suppress the critical options without suppressing a change of die or a defensive reaction. */
export function suppressAssassinCriticals(modifiers?: AssassinAttackModifiers): AssassinAttackModifiers | undefined
{
  if (!modifiers) return;
  const { weakPoint, assassinMove, sixthSense } = modifiers;
  return { weakPoint, assassinMove, sixthSense };
}

export function canUseAssassinAttack(offense: Offense, marker: ManeuverDefinition["warrior"], preferences?: AssassinPreferences): boolean
{
  if (marker === "throatCut")
    return !!selectThroatCutDie(offense, { weapon: preferences?.weapon, pool: preferences?.throatCutPool });
  if (marker === "assassinMove")
    return !!selectAssassinDice(offense, false, { weapon: preferences?.weapon, pool: preferences?.assassinMovePool });
  if (marker === "deadlyPrecision" || marker === "allIn") return assassinWeaponSources(offense).length > 0;
  return true;
}

export const WEAK_POINT_GRADE = 2;
export const SIXTH_SENSE_GRADE_BONUS = 2;
export const SIXTH_SENSE_IMMUNITY = 1;

export type SixthSenseDie = {
  pool: AssassinDamagePool | "maneuverDamage" | "extraDie";
  index: number;
  previousGrade: number;
  grade: number;
  isPhantom: boolean;
};

/** Automatic selection also covers existing dice from queued roll effects. */
export function selectSixthSenseDie(
  offense: Offense, preferred?: AssassinDamagePool, mods: readonly RollModifierEffect[] = [], melee = true,
): SixthSenseDie | undefined
{
  const pools = assassinDamageSources(offense);
  const pool = selectAssassinSource(pools, preferred) ?? pools[0];
  if (pool)
  {
    const die = offense[pool]!;
    return { pool, index: 0, previousGrade: die.grade, grade: die.grade + SIXTH_SENSE_GRADE_BONUS, isPhantom: die.isPhantom };
  }
  const meleeDice = melee ? mods.filter(mod => mod.modifier === "meleeDamage") : [];
  const index = meleeDice.findIndex(mod => (mod.grade ?? 0) > 0);
  if (index >= 0)
  {
    const previousGrade = meleeDice[index]!.grade!;
    return { pool: "maneuverDamage", index, previousGrade, grade: previousGrade + SIXTH_SENSE_GRADE_BONUS, isPhantom: false };
  }
  const extra = mods.find(mod => mod.modifier === "extraDie");
  if (extra)
  {
    const previousGrade = Math.max(1, extra.grade ?? 3);
    return { pool: "extraDie", index: 0, previousGrade, grade: previousGrade + SIXTH_SENSE_GRADE_BONUS, isPhantom: false };
  }
}

export type AssassinDiceReceipt = {
  allIn?: { rank: number; changes: CriticalChange[] };
  deadlyPrecision?: { power: number; changes: CriticalChange[] };
  criticalImpact?: CriticalImpact;
  weakPoint?: { grade: typeof WEAK_POINT_GRADE; removedDice: number; faces: number[] };
  throatCut?: ThroatCutDie & { face: number; criticalDamage: number };
  assassinMove?: AssassinMoveConversion & { survived: boolean };
  sixthSense?: SixthSenseDie & { immunity: typeof SIXTH_SENSE_IMMUNITY; removedDice: number; extraRemoved: number; face?: number };
};

type AssassinMoveConversion = { pool: AssassinDamagePool; weapon: WeaponSlot; previousGrade: number; grade: number };

export type ThroatCutDie = {
  pool: AssassinDamagePool;
  weapon: WeaponSlot;
  critical: Critical;
};

type AssassinDieChoice = { weapon?: WeaponSlot; pool?: AssassinDamagePool };

function selectAssassinDice(offense: Offense, phantom: boolean, choice: AssassinDieChoice)
{
  const pool = selectAssassinSource(assassinDamageSources(offense, phantom), choice.pool);
  const weapon = selectAssassinSource(assassinWeaponSources(offense), choice.weapon);
  if (pool && weapon) return { pool, weapon };
}

export function selectThroatCutDie(offense: Offense, choice: AssassinDieChoice): ThroatCutDie | undefined
{
  const selected = selectAssassinDice(offense, true, choice);
  if (selected) return { ...selected, critical: offense[selected.weapon]!.critical };
}

export function convertAssassinDie(offense: Offense, choice: AssassinDieChoice)
{
  const selected = selectAssassinDice(offense, false, choice);
  if (!selected) return { offense };
  const { pool, weapon } = selected;
  const damage = offense[pool]!;
  const source = offense[weapon]!;
  const conversion: AssassinMoveConversion = {
    pool, weapon, previousGrade: damage.grade, grade: source.grade,
  };
  return {
    offense: { ...offense, [pool]: { ...damage, amount: damage.amount - 1 }, [weapon]: { ...source, amount: source.amount + 1 } },
    conversion,
  };
}

export function prepareAssassinCriticals(offense: Offense, modifiers?: AssassinAttackModifiers)
{
  const { allInRank, criticalPowerOverride } = modifiers ?? {};
  if (allInRank === undefined && criticalPowerOverride === undefined) return { offense };
  const prepared = applyAssassinCriticals(offense, allInRank, criticalPowerOverride);
  const receipt: AssassinDiceReceipt = {
    ...(prepared.changes.length > 0 && allInRank !== undefined && { allIn: { rank: allInRank, changes: prepared.changes } }),
    ...(prepared.changes.length > 0 && criticalPowerOverride !== undefined &&
      { deadlyPrecision: { power: criticalPowerOverride, changes: prepared.changes } }),
  };
  return { offense: prepared.offense, receipt };
}
