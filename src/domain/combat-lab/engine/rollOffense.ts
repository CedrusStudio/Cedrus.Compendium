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
import {
  convertAssassinDie, criticalImpact, prepareAssassinCriticals, selectSixthSenseDie, selectThroatCutDie, SIXTH_SENSE_IMMUNITY,
  type AssassinAttackModifiers, type AssassinDiceReceipt, type CriticalImpact, type SixthSenseDie,
} from "./assassinDice";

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
  assassinDice?: AssassinDiceReceipt;
  resolvedCriticalImpact?: CriticalImpact;
  sixthSenseFace?: number;
};

type DamageDieLocation = Pick<DevilDamageDie, "pool"> & { index: number };
export type ContestDamageDie = DamageOffense & { amount: 1 };
export type ContestDieReceipt = Pick<ContestDamageDie, "grade" | "bonus" | "isPhantom"> & { roll?: number };

function increaseSixthSenseDie(offense: Offense, die: SixthSenseDie | undefined, additions: DamageOffense[], late: DamageOffense[])
{
  if (!die) return { offense };
  if (die.pool === "maneuverDamage" || die.pool === "extraDie")
  {
    const increased = (die.pool === "maneuverDamage" ? additions : late)[die.index]!;
    increased.grade = die.grade;
    return { offense, increased };
  }
  const pool = offense[die.pool]!;
  const increased: DamageOffense = { amount: 1, grade: die.grade, bonus: 0, isPhantom: die.isPhantom };
  return {
    offense: { ...offense, [die.pool]: { ...pool, amount: pool.amount - 1 } }, increased, splitPoolDie: increased,
  };
}

/** A late die competes for immunity with the other pools. Only survivors
 * roll once, after choosing a blow, even with advantage or disadvantage. */
export function prepareDamageDice(
  offense: Offense, immunity: number, mods: readonly RollModifierEffect[], melee: boolean, legacyW16 = false,
  devilDie?: DevilDamageDie, chessSwap = false, contestDamageDie?: ContestDamageDie,
  deflect?: { preferred?: WeaponSlot },
  assassinDice?: AssassinAttackModifiers,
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
  const critical = prepareAssassinCriticals(offense, assassinDice);
  const move = assassinDice?.assassinMove ? convertAssassinDie(critical.offense, assassinDice.assassinMove) : undefined;
  const ready = move?.offense ?? critical.offense;
  const throatCut = assassinDice?.throatCut && selectThroatCutDie(ready, assassinDice.throatCut);
  const conversion = chessSwap && melee ? prepareChessSwap(ready) : undefined;
  const swapped = conversion?.pools.length ? conversion : undefined;
  const prepared = swapped?.offense ?? ready;
  // A deflected weapon cannot revoke the phantom copy already created by Chess Swap.
  const { offense: weaponOffense, deflectedWeapon } = deflect
    ? deflectWeapon(prepared, deflect.preferred) : { offense: prepared, deflectedWeapon: undefined };
  const pending = devilDie ? withDevilDamageDie(weaponOffense, devilDie) : weaponOffense;
  const sixthSense = assassinDice?.sixthSense && selectSixthSenseDie(
    pending, assassinDice.sixthSense.pool, legacyW16 ? mods.filter(mod => mod.modifier !== "extraDie") : mods, melee,
  );
  const augmented = increaseSixthSenseDie(pending, sixthSense, additions, late);
  const extra = [...additions, ...late, ...(contestDie ? [contestDie] : []), ...(augmented.splitPoolDie ? [augmented.splitPoolDie] : [])];
  const result = removeDice(augmented.offense, immunity + (sixthSense ? SIXTH_SENSE_IMMUNITY : 0), extra, contestDie);
  // Low Kick's −1 belongs to its die. A removed die leaves no flat penalty.
  const contestDieIndex = contestDie?.amount ? additions.reduce((sum, die) => sum + die.amount, 0) : undefined;
  if (contestDie?.amount) additions.push(contestDie);
  // Immunity removes from the front of a pool of identical dice. The added
  // die is the last surviving roll in its pool, if any remain.
  const surviving = devilDie ? result.offense[devilDie.pool]?.amount ?? 0 : 0;
  const grantedDie = devilDie && surviving > 0 ? { pool: devilDie.pool, index: surviving - 1 } : undefined;
  const increasedManeuverIndex = sixthSense?.pool === "maneuverDamage" && augmented.increased?.amount
    ? additions.slice(0, sixthSense.index).reduce((sum, item) => sum + item.amount, 0) : undefined;
  let increasedExtraIndex: number | undefined;
  let next = 0;
  let survivingExtras = 0;
  const survivors = mods.flatMap(mod =>
  {
    if (legacyW16 || mod.modifier !== "extraDie") return [mod];
    const die = late[next++]!;
    if (!die.amount) return [];
    const index = survivingExtras++;
    if (die !== augmented.increased) return [mod];
    increasedExtraIndex = index;
    return [{ ...mod, grade: die.grade }];
  });
  const sixthSenseRoll: WarriorDiceModifiers["sixthSenseDie"] = sixthSense && (
    augmented.splitPoolDie?.amount ? { pool: "sixthSenseDamage", index: 0, grade: sixthSense.grade }
      : increasedManeuverIndex !== undefined ? { pool: "maneuverDamage", index: increasedManeuverIndex, grade: sixthSense.grade }
      : increasedExtraIndex !== undefined ? { pool: "extraDie", index: increasedExtraIndex, grade: sixthSense.grade } : undefined
  );
  // Both rules choose the first interchangeable die in a profile pool. When
  // Sixth Sense splits it out, keep the copied critical on the same die.
  const throatCutDie: WarriorDiceModifiers["throatCutDie"] = throatCut && (
    sixthSenseRoll?.pool === "sixthSenseDamage" && throatCut.pool === sixthSense?.pool
      ? { ...throatCut, rollPool: "sixthSenseDamage" } : throatCut
  );
  const criticalReceipt = survivingAssassinCriticals(result.offense, critical.receipt);
  const moveReceipt = move?.conversion && {
    ...move.conversion, survived: (result.offense[move.conversion.weapon]?.amount ?? 0) > 0,
  };
  const receipt: AssassinDiceReceipt | undefined = criticalReceipt || moveReceipt || sixthSense ? {
    ...criticalReceipt, ...(moveReceipt && { assassinMove: moveReceipt }),
    ...(sixthSense && { sixthSense: {
      ...sixthSense, immunity: SIXTH_SENSE_IMMUNITY, removedDice: result.removedDice,
      extraRemoved: Math.max(0, result.removedDice - Math.max(0, Math.floor(immunity))),
    } }),
  } : undefined;
  const criticalChanges = criticalReceipt?.allIn?.changes ?? criticalReceipt?.deadlyPrecision?.changes;
  const assassinRolls: WarriorDiceModifiers | undefined = throatCutDie || (assassinDice?.weakPoint && result.removedDice) || sixthSenseRoll || criticalChanges ? {
    ...(throatCutDie && { throatCutDie }),
    ...(assassinDice?.weakPoint && result.removedDice && { weakPointDice: result.removedDice }),
    ...(sixthSenseRoll && { sixthSenseDie: sixthSenseRoll }),
    ...(criticalChanges && { criticalChanges }),
  } : undefined;
  return {
    ...result, additions, survivors, grantedDie, chessSwap: swapped, contestDieIndex, deflectedWeapon, assassinDice: receipt, assassinRolls,
  };
}

function survivingAssassinCriticals(offense: Offense, receipt: AssassinDiceReceipt | undefined): AssassinDiceReceipt | undefined
{
  if (!receipt) return;
  const allIn = receipt.allIn?.changes.filter(change => offense[change.weapon]?.amount);
  const deadlyPrecision = receipt.deadlyPrecision?.changes.filter(change => offense[change.weapon]?.amount);
  if (!allIn?.length && !deadlyPrecision?.length) return;
  return {
    ...(allIn?.length && receipt.allIn && { allIn: { ...receipt.allIn, changes: allIn } }),
    ...(deadlyPrecision?.length && receipt.deadlyPrecision && { deadlyPrecision: { ...receipt.deadlyPrecision, changes: deadlyPrecision } }),
  };
}

export function rollMeleeDamage(
  offense: Offense, immunity: number, random: RandomSource, mods: RollModifierEffect[], followUpStrikeRank?: number,
  warriorDice?: WarriorDiceModifiers, legacyW16 = false, discardLowestWeapon?: WeaponSlot,
  legacyFollowUpStrike = false, devilDie?: DevilDamageDie, chessSwap = false, contestDamageDie?: ContestDamageDie,
  deflect?: { preferred?: WeaponSlot },
  assassinDice?: AssassinAttackModifiers,
): ModifiedOffenseRoll & { removedDice: number; deflectedWeapon?: WeaponSlot }
{
  const effective = prepareDamageDice(offense, immunity, mods, true, legacyW16, devilDie, chessSwap, contestDamageDie, deflect, assassinDice);
  const dice = effective.assassinRolls ? { ...warriorDice, ...effective.assassinRolls } : warriorDice;
  const rolled = rollOffenseWithModifiers(
    effective.offense, random, effective.survivors, effective.additions, followUpStrikeRank, dice, discardLowestWeapon, legacyFollowUpStrike,
    effective.grantedDie, effective.chessSwap, effective.contestDieIndex,
  );
  return {
    ...rolled,
    ...(effective.deflectedWeapon && { deflectedWeapon: effective.deflectedWeapon }),
    ...assassinDiceReceipt(rolled, effective.assassinDice),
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
    warriorDice?.sureBlow || warriorDice?.instinctiveAttack || warriorDice?.placedShotWeapon || warriorDice?.phantomShotDieGrade ||
    warriorDice?.weakPointDice || warriorDice?.throatCutDie || warriorDice?.sixthSenseDie)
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
  const resolvedCriticalImpact = warriorDice?.criticalChanges && criticalImpact(warriorDice.criticalChanges, [
    ...chosen.leadingRolls.map(([face]) => ({ weapon: "leadingWeapon" as const, face, grade: offense.leadingWeapon.grade })),
    ...(offense.secondaryWeapon ? chosen.secondaryRolls.map(([face]) => ({
      weapon: "secondaryWeapon" as const, face, grade: offense.secondaryWeapon!.grade,
    })) : []),
  ]);
  return {
    total: total + (followUpStrike?.roll ?? 0),
    critical: chosen.breakdown.critical,
    criticalBonus: chosen.breakdown.criticalBonus,
    rolledDice: countOffenseDice(offense) + additions.reduce((n, die) => n + (die.grade > 0 ? die.amount : 0), 0)
      + rollMods.filter(mod => mod.modifier === "extraDie").length + Number(!!followUpStrike),
    weaponDice: offense.leadingWeapon.amount + (offense.secondaryWeapon?.amount ?? 0),
    ...(chosen.devilDamageRoll !== undefined && { devilDamageRoll: chosen.devilDamageRoll }),
    ...(chosen.contestDieFace !== undefined && { contestDieFace: chosen.contestDieFace }),
    ...(resolvedCriticalImpact && { resolvedCriticalImpact }),
    ...(followUpStrike && { followUpStrike }),
    ...(trigger === "manual" && { followUpStrikePending: true as const }),
  };
}

export function assassinDiceReceipt(rolled: ModifiedOffenseRoll, prepared?: AssassinDiceReceipt)
{
  if (!prepared && !rolled.assassinDice) return {};
  const sixthSense = prepared?.sixthSense;
  const changes = prepared?.allIn?.changes ?? prepared?.deadlyPrecision?.changes;
  const impact = rolled.resolvedCriticalImpact;
  // An ordinary one-weapon critical already identifies its changed pool.
  // Keep the extra receipt when attribution or a removed critical is otherwise hidden.
  const needImpact = impact && changes && (changes.length > 1 || impact.lost > 0 || rolled.critical !== (impact.gained > 0));
  return { assassinDice: {
    ...rolled.assassinDice, ...prepared,
    ...(needImpact && { criticalImpact: impact }),
    ...(sixthSense && rolled.sixthSenseFace !== undefined && { sixthSense: { ...sixthSense, face: rolled.sixthSenseFace } }),
  } };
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
