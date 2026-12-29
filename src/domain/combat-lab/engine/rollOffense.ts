/**
 * Deterministic roll of a full `Offense` (leading + secondary weapon + damage
 * bonuses), reusing the SAME roll helpers as the interactive combat panel
 * (`handleWeaponDamageRolls` / `handleDamageOffenseRolls` in
 * characters/combat/Offense.ts) — the only difference is that randomness comes
 * from a seeded `RandomSource` instead of `Math.random`.
 *
 * This mirrors `calculateTotalDamage()` in
 * application/characters/combat/useCombatRolls.ts, but as a pure function.
 */

import { countOffenseDice, deflectWeapon } from "./duelDefense";
import {
  expectedDie,
  expectedWeaponDie,
  handleWeaponDamageRolls,
  handleDamageOffenseRolls,
  roll,
  type DamageOffense,
  type Offense,
  type WeaponOffense,
  type WeaponSlot,
} from "@/domain/characters/combat/Offense";
import { followUpStrikeDamageGrade, followUpStrikeTrigger, type FollowUpStrikeRoll } from "@/domain/characters/combat/followUpStrike";
import type { DamageSpec, RollModifierEffect } from "@/domain/combat-lab/effects/Effect";
import { rollWarriorAttack, type WarriorDiceDetails, type WarriorDiceModifiers } from "@/domain/combat-lab/engine/warriorDice";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";
import { withDevilDamageDie, type DevilDamageDie } from "./bestiaryDamage";
import { prepareChessSwap, type ChessSwapPreparation, type ChessSwapReceipt } from "./chessSwap";

export { applyStaggerToOffense, stripCritical } from "@/domain/characters/combat/Offense";

export type OffenseRollBreakdown =
{
  total: number;
  leading: number;
  secondary: number;
  damageBonus: number;
  additionalDamageBonus: number;
  /** True if any weapon die landed in its critical range. */
  critical: boolean;
  criticalBonus: number;
};

/**
 * Roll every component of an `Offense` and sum them. Weapon dice go through
 * `handleWeaponDamageRolls` (which folds in critical damage); flat damage
 * bonuses through `handleDamageOffenseRolls`.
 */
export function rollOffense(offense: Offense, random: RandomSource): OffenseRollBreakdown
{
  return rollOffensePools(offense, random).breakdown;
}

function rollOffensePools(offense: Offense, random: RandomSource, grantedDie?: DamageDieLocation)
{
  const leadingResult = handleWeaponDamageRolls(offense.leadingWeapon, random);
  const secondaryResult = offense.secondaryWeapon
    ? handleWeaponDamageRolls(offense.secondaryWeapon, random)
    : { total: 0, rolls: [] as [number, boolean][] };
  const damageBonusResult = handleDamageOffenseRolls(offense.damageBonus, random);
  const additionalDamageBonusResult = handleDamageOffenseRolls(offense.additionalDamageBonus, random);
  const devilDamageRoll = grantedDie &&
    (grantedDie.pool === "damageBonus" ? damageBonusResult : additionalDamageBonusResult).rolls[grantedDie.index];

  const leadingCriticals = leadingResult.rolls.filter(([, isCrit]) => isCrit).length;
  const secondaryCriticals = secondaryResult.rolls.filter(([, isCrit]) => isCrit).length;
  const criticalBonus = leadingCriticals * offense.leadingWeapon.critical.power
    + secondaryCriticals * (offense.secondaryWeapon?.critical.power ?? 0);

  const breakdown: OffenseRollBreakdown = {
    total: leadingResult.total + secondaryResult.total + damageBonusResult.total + additionalDamageBonusResult.total,
    leading: leadingResult.total,
    secondary: secondaryResult.total,
    damageBonus: damageBonusResult.total,
    additionalDamageBonus: additionalDamageBonusResult.total,
    critical: criticalBonus > 0,
    criticalBonus,
  };
  return {
    breakdown, leadingRolls: leadingResult.rolls, secondaryRolls: secondaryResult.rolls,
    devilDamageRoll,
  };
}

/**
 * Apply Niewrażliwość (immunity): remove `immunity` non-phantom dice from an
 * offense before rolling. Rulebook: "o ile mniej kości, z wyłączeniem kości
 * widmowych, będzie stosował przeciwnik... Przeciwnik sam wybiera, która kość
 * jest redukowana." A rational attacker drops the lowest-value dice first, so
 * we minimize expected damage lost, including per-die weapon bonuses and
 * critical damage. Flat bonuses are unaffected by removing dice.
 */
export function applyImmunity(offense: Offense, immunity: number): Offense
{
  return applyImmunityWithCount(offense, immunity).offense;
}

export function applyImmunityWithCount(offense: Offense, immunity: number): { offense: Offense; removedDice: number }
{
  return removeDice(offense, immunity, []);
}

/** Ordinary dice granted by a maneuver share the attack's immunity selection.
 * Only temporary dice and the cloned offense are mutated. */
function removeDice(offense: Offense, immunity: number, extra: DamageOffense[], contestDie?: DamageOffense): { offense: Offense; removedDice: number }
{
  const requested = Math.max(0, Math.floor(immunity));
  let toRemove = requested;
  if (toRemove === 0) return { offense, removedDice: 0 };

  const next: Offense = {
    ...offense,
    leadingWeapon: { ...offense.leadingWeapon },
    secondaryWeapon: offense.secondaryWeapon ? { ...offense.secondaryWeapon } : undefined,
    damageBonus: { ...offense.damageBonus },
    additionalDamageBonus: offense.additionalDamageBonus ? { ...offense.additionalDamageBonus } : undefined,
  };

  const weapons = [next.leadingWeapon, next.secondaryWeapon]
    .filter((pool): pool is WeaponOffense => !!pool)
    .map(pool => ({ pool, loss: expectedWeaponDie(pool) }));
  const damage = [next.damageBonus, next.additionalDamageBonus, ...extra]
    .filter((pool): pool is DamageOffense => !!pool)
    .map(pool => ({ pool, loss: expectedDie(pool.grade) + (pool === contestDie ? pool.bonus : 0) }));
  const candidates = [...weapons, ...damage]
    .filter(({ pool }) => !pool.isPhantom && pool.amount > 0)
    .sort((a, b) => a.loss - b.loss);

  for (const { pool } of candidates)
  {
    if (toRemove === 0) break;
    const removed = Math.min(pool.amount, toRemove);
    pool.amount -= removed;
    toRemove -= removed;
  }

  return { offense: next, removedDice: requested - toRemove };
}

type ModifiedOffenseRoll = Pick<OffenseRollBreakdown, "total" | "critical" | "criticalBonus"> & {
  weaponDice: number;
  rolledDice: number;
  devilDamageRoll?: number;
  contestDieFace?: number;
  phantomShotDieFace?: number;
  followUpStrike?: FollowUpStrikeRoll;
  followUpStrikePending?: true;
  warriorDice?: WarriorDiceDetails;
  chessSwap?: ChessSwapReceipt;
};

type DamageDieLocation = Pick<DevilDamageDie, "pool"> & { index: number };
export type ContestDamageDie = DamageOffense & { amount: 1 };
export type ContestDieReceipt = Pick<ContestDamageDie, "grade" | "bonus" | "isPhantom"> & { roll?: number };

/** A late die competes for immunity with the other pools. Only survivors
 * roll once, after choosing a blow, even with advantage or disadvantage. */
export function prepareDamageDice(
  offense: Offense, immunity: number, mods: readonly RollModifierEffect[], melee: boolean, legacyW16 = false,
  devilDie?: DevilDamageDie, chessSwap = false, contestDamageDie?: ContestDamageDie,
  deflect?: { preferred?: WeaponSlot },
)
{
  const additions = mods.flatMap(mod => melee && mod.modifier === "meleeDamage"
    ? [{ amount: mod.grade ? 1 : 0, grade: mod.grade ?? 0, bonus: mod.bonus ?? 0, isPhantom: false }]
    : []);
  const contestDie = contestDamageDie && { ...contestDamageDie };
  const late = legacyW16 ? [] : mods.flatMap(mod => mod.modifier === "extraDie"
    ? [{ amount: 1, grade: Math.max(1, mod.grade ?? 3), bonus: 0, isPhantom: false }]
    : []);
  // The shortened weapon dice compete for immunity. The phantom copies
  // are already granted and stay outside that selection.
  const conversion = chessSwap && melee ? prepareChessSwap(offense) : undefined;
  const swapped = conversion?.pools.length ? conversion : undefined;
  const prepared = swapped?.offense ?? offense;
  // A deflected weapon cannot revoke the phantom copy already created by Chess Swap.
  const { offense: weaponOffense, deflectedWeapon } = deflect
    ? deflectWeapon(prepared, deflect.preferred) : { offense: prepared, deflectedWeapon: undefined };
  const pending = devilDie ? withDevilDamageDie(weaponOffense, devilDie) : weaponOffense;
  const extra = contestDie ? [...additions, ...late, contestDie] : [...additions, ...late];
  const result = removeDice(pending, immunity, extra, contestDie);
  // Low Kick's −1 belongs to its die. A removed die leaves no flat penalty.
  const contestDieIndex = contestDie?.amount ? additions.reduce((sum, die) => sum + die.amount, 0) : undefined;
  if (contestDie?.amount) additions.push(contestDie);
  // Immunity removes from the front of a pool of identical dice. The added
  // die is the last surviving roll in its pool, if any remain.
  const surviving = devilDie ? result.offense[devilDie.pool]?.amount ?? 0 : 0;
  const grantedDie = devilDie && surviving > 0 ? { pool: devilDie.pool, index: surviving - 1 } : undefined;
  let next = 0;
  const survivors = mods.filter(mod => legacyW16 || mod.modifier !== "extraDie" || late[next++]!.amount > 0);
  return { ...result, additions, survivors, grantedDie, chessSwap: swapped, contestDieIndex, deflectedWeapon };
}

export function rollMeleeDamage(
  offense: Offense, immunity: number, random: RandomSource, mods: RollModifierEffect[], followUpStrikeRank?: number,
  warriorDice?: WarriorDiceModifiers, legacyW16 = false, discardLowestWeapon?: WeaponSlot,
  legacyFollowUpStrike = false, devilDie?: DevilDamageDie, chessSwap = false, contestDamageDie?: ContestDamageDie,
  deflect?: { preferred?: WeaponSlot },
): ModifiedOffenseRoll & { removedDice: number; deflectedWeapon?: WeaponSlot }
{
  const effective = prepareDamageDice(offense, immunity, mods, true, legacyW16, devilDie, chessSwap, contestDamageDie, deflect);
  return {
    ...rollOffenseWithModifiers(
      effective.offense, random, effective.survivors, effective.additions, followUpStrikeRank, warriorDice, discardLowestWeapon, legacyFollowUpStrike,
      effective.grantedDie, effective.chessSwap, effective.contestDieIndex,
    ),
    ...(effective.deflectedWeapon && { deflectedWeapon: effective.deflectedWeapon }),
    removedDice: effective.removedDice,
  };
}

/**
 * Roll an offense applying T2b roll modifiers deterministically:
 *   - advantage/disadvantage → roll the whole offense twice, keep higher/lower total;
 *   - extraDie → add a separate damage die of rank `grade` on top.
 * Shared by melee (`resolveAttack`) and ranged (`resolveRangedAttack`) so both
 * behave identically. A melee perk checks the weapon faces of the selected blow.
 * Extra rolls consume additional draws from the seeded rng.
 */
export function rollOffenseWithModifiers(
  offense: Offense,
  random: RandomSource,
  rollMods: RollModifierEffect[],
  additions: readonly DamageSpec[] = [],
  followUpStrikeRank?: number,
  warriorDice?: WarriorDiceModifiers,
  discardLowestWeapon?: WeaponSlot,
  legacyFollowUpStrike = false,
  grantedDie?: DamageDieLocation,
  chessSwap?: ChessSwapPreparation,
  contestDieIndex?: number,
): ModifiedOffenseRoll
{
  if (chessSwap || discardLowestWeapon || warriorDice?.echo || warriorDice?.preciseStrike || warriorDice?.zeal ||
    warriorDice?.sureBlow || warriorDice?.instinctiveAttack || warriorDice?.placedShotWeapon || warriorDice?.phantomShotDieGrade)
    return rollWarriorAttack(
      offense, random, rollMods, additions, followUpStrikeRank, warriorDice ?? {}, discardLowestWeapon, legacyFollowUpStrike, grantedDie, chessSwap, contestDieIndex,
    );
  const hasAdvantage = rollMods.some(m => m.modifier === "advantage");
  const hasDisadvantage = rollMods.some(m => m.modifier === "disadvantage");

  // A maneuver die is part of each candidate blow. The separate extraDie
  // modifier still grants its single roll after the winning blow is selected.
  function rollBlow()
  {
    const blow = rollOffensePools(offense, random, grantedDie);
    let contestDieFace: number | undefined;
    for (const [index, extra] of additions.entries())
    {
      const damage = rollDamageSpec(extra, random);
      blow.breakdown.total += damage;
      if (contestDieIndex !== undefined && index === additions.length - 1) contestDieFace = damage - extra.bonus;
    }
    return { ...blow, contestDieFace };
  }

  const first = rollBlow();
  let chosen = first;
  if (hasAdvantage || hasDisadvantage)
  {
    const second = rollBlow();
    chosen = hasAdvantage
      ? (second.breakdown.total > first.breakdown.total ? second : first)
      : (second.breakdown.total < first.breakdown.total ? second : first);
  }

  let total = chosen.breakdown.total;
  for (const mod of rollMods)
  {
    if (mod.modifier === "extraDie")
    {
      total += rollDamageSpec({ amount: 1, grade: Math.max(1, mod.grade ?? 3), bonus: 0 }, random);
    }
  }

  const followUpGrade = followUpStrikeDamageGrade(followUpStrikeRank);
  // Grade-zero pools retain their historical damage, but they have no natural face.
  const leadingRolls = legacyFollowUpStrike || offense.leadingWeapon.grade > 0 ? chosen.leadingRolls : [];
  const secondaryRolls = legacyFollowUpStrike || (offense.secondaryWeapon?.grade ?? 0) > 0 ? chosen.secondaryRolls : [];
  const trigger = followUpGrade ? followUpStrikeTrigger(leadingRolls, secondaryRolls, legacyFollowUpStrike) : "none";
  const followUpStrike = followUpGrade && trigger === "single" ? { grade: followUpGrade, roll: roll(followUpGrade, random) } : undefined;
  return {
    total: total + (followUpStrike?.roll ?? 0),
    critical: chosen.breakdown.critical,
    criticalBonus: chosen.breakdown.criticalBonus,
    rolledDice: countOffenseDice(offense) + additions.reduce((n, die) => n + (die.grade > 0 ? die.amount : 0), 0)
      + rollMods.filter(mod => mod.modifier === "extraDie").length + Number(!!followUpStrike),
    weaponDice: offense.leadingWeapon.amount + (offense.secondaryWeapon?.amount ?? 0),
    ...(chosen.devilDamageRoll !== undefined && { devilDamageRoll: chosen.devilDamageRoll }),
    ...(chosen.contestDieFace !== undefined && { contestDieFace: chosen.contestDieFace }),
    ...(followUpStrike && { followUpStrike }),
    ...(trigger === "manual" && { followUpStrikePending: true as const }),
  };
}

/** Roll a bare `DamageSpec` (used by damage effects). Reuses the flat-bonus path. */
export function rollDamageSpec(spec: DamageSpec, random: RandomSource): number
{
  const { total } = handleDamageOffenseRolls(
    { amount: spec.amount, grade: spec.grade, bonus: spec.bonus, isPhantom: spec.isPhantom ?? false },
    random,
  );
  return total;
}
