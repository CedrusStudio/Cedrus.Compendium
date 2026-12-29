import { PathsFrom } from "@/common/global/pathTypes";
import { defaultDiceGrade } from "@/domain/diceDefaults";
import { ulid } from "ulid";
import { Entity } from "@/domain/Entity";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";

export type Offense = Entity &
{
  description?: string;
  leadingWeapon: WeaponOffense;
  secondaryWeapon?: WeaponOffense;
  damageBonus: DamageOffense;
  additionalDamageBonus?: DamageOffense;
};

export type DamageOffense =
{
  amount: number;
  grade: number;
  bonus: number;
  isPhantom: boolean;
};

export type WeaponOffense = DamageOffense &
{
  critical: Critical;
}

export const pathToOffenseField = <K extends keyof Offense>(index: number, field: K): `offenses.${number}.${K}` => `offenses.${index}.${field}`;
export const leadingOffenseField = (index: number) => pathToOffenseField(index, "leadingWeapon");
export const secondaryOffenseField = (index: number) => pathToOffenseField(index, "secondaryWeapon");
export const damageOffenseField = (index: number) => pathToOffenseField(index, "damageBonus");
export const additionalDamageOffenseField = (index: number) => pathToOffenseField(index, "additionalDamageBonus");

export type WeaponOffensePath =`offenses.${number}.${PathsFrom<Offense, WeaponOffense | undefined>}`;
export type DamageOffensePath = Exclude<`offenses.${number}.${PathsFrom<Offense, DamageOffense>}`, WeaponOffensePath>;
export type AdditionalDamageOffensePath = Exclude<`offenses.${number}.${PathsFrom<Offense, DamageOffense | undefined>}`, WeaponOffensePath | DamageOffensePath>;

export type Critical =
{
  power: number;
  range: number;
}

export function toOffenseString(offense: { amount: number; grade: number; bonus: number; isPhantom?: boolean; critical?: Critical }, usePlusSignWhenDiceIsPresent?: boolean): string
{
  if (offense.amount <= 0 && offense.critical) return "";

  const bonusValueWithSign = offense.bonus !== 0 ? `${offense.bonus >=0 ? "+" : ""}${offense.bonus}` : "";

  if (offense.grade <= 0 || offense.amount <= 0) 
  {
    return bonusValueWithSign;
  }

  return `${usePlusSignWhenDiceIsPresent ? "+" : ""}${offense.amount}${offense.amount > 1 ? "(" : ""}k${offense.grade * 2}${offense.isPhantom ? "w" : ""}${bonusValueWithSign}${offense.amount > 1 ? ")" : ""}`;
}

export function toDamageOffenseString(offense: DamageOffense, usePlusSignWhenDiceIsPresent?: boolean): string
{
  const bonus = offense.bonus === 0 ? "" : `${offense.bonus > 0 ? "+" : ""}${offense.bonus}`;
  if (offense.amount <= 0 || offense.grade <= 0) return bonus;

  const prefix = usePlusSignWhenDiceIsPresent ? "+" : "";
  return `${prefix}${offense.amount}k${offense.grade * 2}${offense.isPhantom ? "w" : ""}${bonus}`;
}

export function toCriticalRangeString(weaponOffense: WeaponOffense): string
{
  return `${Math.max(weaponOffense.grade * 2 - weaponOffense.critical.range, 0)}-${weaponOffense.grade * 2}`;
}

export function handleWeaponDamageRolls(offense: WeaponOffense, random: RandomSource = Math.random) : { total: number, rolls: [number, boolean][] }
{
  let totalOffenseDamage = 0;
  const rolls: [number, boolean][] = [];

  for (let i = 0; i < offense.amount; i++)
  {
    const [damageWithoutCritical, criticalDamage] = calculateWeaponDamageRoll(offense, random);
    const weaponDiceDamageWithoutCritical = damageWithoutCritical + offense.bonus;
    rolls.push([damageWithoutCritical, criticalDamage > 0]);
    totalOffenseDamage += (weaponDiceDamageWithoutCritical + criticalDamage);
  }

  return { total: totalOffenseDamage, rolls };
};

export function handleDamageOffenseRolls(offense: DamageOffense | undefined, random: RandomSource = Math.random) : { total: number, rolls: number[] }
{
  if (!offense)
  {
    return { total: 0, rolls: [] };
  }

  let totalDamageBonus = 0;
  const rolls: number[] = [];

  for (let i = 0; i < offense.amount; i++)
  {
    const damageBonusRoll = roll(offense.grade, random);
    rolls.push(damageBonusRoll);
    totalDamageBonus += damageBonusRoll;
  }

  return { total: totalDamageBonus + offense.bonus, rolls };
}

/**
 * Roll a single die of the given grade (a `k(grade*2)` die).
 *
 * `random` defaults to `Math.random` so all existing callers (and their tests,
 * which stub `Math.random`) are unaffected. The deterministic engine passes a
 * seeded source (`rng.next`) instead — see combat-lab/rng/Rng.ts.
 */
export function roll(grade: number, random: RandomSource = Math.random): number
{
  return Math.floor(random() * grade * 2) + 1;
}

export function calculateWeaponDamageRoll(offense: WeaponOffense, random: RandomSource = Math.random) : [damage: number, critical: number]
{
  const weaponDamageRoll = roll(offense.grade, random);
  const criticalDamage = calculateCriticalDamage(offense, weaponDamageRoll);
  return [ weaponDamageRoll, criticalDamage ];
}

export function calculateCriticalDamage(offense: Pick<WeaponOffense, "grade" | "critical">, roll: number): number
{
  return roll >= (offense.grade * 2 - offense.critical.range) ? offense.critical.power : 0;
}

export const allowedDiceGrades = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const satisfies readonly number[];

/** One damage die from the whole points of a winning margin. Grade zero grants no die. */
export function damageDieGradeForMargin(margin: number): number
{
  return Math.max(0, Math.min(allowedDiceGrades.at(-1)!, Math.floor(margin)));
}

export const allowedDiceBonuses = [-10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25] as const satisfies readonly number[];

export const allowedDiceAmounts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const satisfies readonly number[];

export const allowedCriticalRanges = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30] as const satisfies readonly number[];

export const allowedCriticalPowers = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30] as const satisfies readonly number[];

export const CreateWeaponOffense = (criticalPower = 1): WeaponOffense =>
({
  amount: 1,
  grade: defaultDiceGrade,
  bonus: 0,
  isPhantom: false,
  critical: { power: criticalPower, range: 0 }
});

export const defaultWeaponOffense: WeaponOffense = CreateWeaponOffense();

export const CreateDamageOffense = (): DamageOffense => 
({
  amount: 1,
  grade: defaultDiceGrade,
  bonus: 0,
  isPhantom: false
});

const defaultOffense: Omit<Offense, "id"> =
{
  name: "Nowa Ofensywa",
  description: "Opis ofensywy",
  leadingWeapon: defaultWeaponOffense,
  secondaryWeapon: undefined,
  damageBonus: { amount: 1, grade: defaultDiceGrade, bonus: 0, isPhantom: false }
};

export const CreateDefaultOffense = (): Offense => ({...defaultOffense, id: ulid()});
/**
 * Zero out the critical window on every weapon component of an offense, so a
 * roll can never land a crit ("nie można zadać krytycznych obrażeń"). Flat
 * damage bonuses carry no crit. Returns a copy; the input is not mutated.
 */
export function stripCritical(offense: Offense): Offense
{
  const noCrit = <T extends { critical: { power: number; range: number } }>(w: T): T => ({ ...w, critical: { power: 0, range: 0 } });
  return {
    ...offense,
    leadingWeapon: noCrit(offense.leadingWeapon),
    secondaryWeapon: offense.secondaryWeapon ? noCrit(offense.secondaryWeapon) : undefined,
  };
}

export type WeaponSlot = "leadingWeapon" | "secondaryWeapon";

/** Stagger can remove a phantom weapon die. Without a manual choice, remove
 * the least valuable surviving die after suppressing criticals.
 */
export function applyStaggerToOffense(offense: Offense, preferred?: WeaponSlot): Offense
{
  const staggered = stripCritical(offense);
  const candidates = [staggered.leadingWeapon, staggered.secondaryWeapon]
    .filter((pool): pool is WeaponOffense => !!pool && pool.amount > 0)
    .sort((a, b) => expectedWeaponDie(a) - expectedWeaponDie(b));
  const selected = (preferred && candidates.find(pool => pool === staggered[preferred])) || candidates[0];
  if (selected) selected.amount--;
  return staggered;
}

/** Average result of a `k(grade*2)` die: (2*grade + 1) / 2. */
export function expectedDie(grade: number): number
{
  return grade <= 0 ? 0 : (2 * grade + 1) / 2;
}

/** Expected damage lost when one die is removed from a weapon pool. */
export function expectedWeaponDie(weapon: WeaponOffense): number
{
  const faces = Math.max(1, weapon.grade * 2);
  const critChance = Math.min(1, Math.max(0, (weapon.critical.range + 1) / faces));
  return expectedDie(weapon.grade) + weapon.bonus + weapon.critical.power * critChance;
}
