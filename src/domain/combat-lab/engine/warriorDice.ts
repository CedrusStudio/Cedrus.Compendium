import { followUpStrikeDamageGrade, followUpStrikeTrigger, type FollowUpStrikeRoll } from "@/domain/characters/combat/followUpStrike";
import { calculateCriticalDamage, roll, type Offense, type WeaponOffense, type WeaponSlot } from "@/domain/characters/combat/Offense";
import type { DamageSpec, RollModifierEffect } from "@/domain/combat-lab/effects/Effect";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";
import type { PlacedShotWeapon } from "./advancedShots";
import type { ChessSwapPreparation, ChessSwapReceipt } from "./chessSwap";
import { criticalImpact, WEAK_POINT_GRADE, type AssassinDiceReceipt, type CriticalChange, type ThroatCutDie } from "./assassinDice";

export type PreciseStrikeRank = 1 | 2 | 3 | 4;

type WeaponDiceBonuses =
{
  weaponGradeBonus?: number;
  criticalPowerBonus?: number;
  criticalRangeBonus?: number;
};

/** Shift both weapon pools. Damage dice keep their original rules. */
export function modifyWeaponDice(offense: Offense, bonuses?: WeaponDiceBonuses): Offense
{
  const { weaponGradeBonus = 0, criticalPowerBonus = 0, criticalRangeBonus = 0 } = bonuses ?? {};
  if (!weaponGradeBonus && !criticalPowerBonus && !criticalRangeBonus) return offense;

  function modify(weapon: WeaponOffense): WeaponOffense
  {
    if (!weapon.amount) return weapon;
    return {
      ...weapon,
      grade: weapon.grade + weaponGradeBonus,
      critical: {
        power: weapon.critical.power + criticalPowerBonus,
        range: weapon.critical.range + criticalRangeBonus,
      },
    };
  }

  return {
    ...offense,
    leadingWeapon: modify(offense.leadingWeapon),
    secondaryWeapon: offense.secondaryWeapon && modify(offense.secondaryWeapon),
  };
}

type PreciseStrikeChoice = PreciseStrikeRank | ((damageEligible: boolean) => PreciseStrikeRank | undefined);

export type WarriorDiceModifiers =
{
  echo?: true;
  preciseStrike?: PreciseStrikeChoice;
  zeal?: true;
  sureBlow?: true;
  instinctiveAttack?: number;
  placedShotWeapon?: PlacedShotWeapon;
  phantomShotDieGrade?: number;
  weakPointDice?: number;
  criticalChanges?: readonly CriticalChange[];
  throatCutDie?: ThroatCutDie & { rollPool?: "sixthSenseDamage" };
  sixthSenseDie?: DieLocation;
};

export type WarriorDicePool =
  | "leadingWeapon"
  | "secondaryWeapon"
  | "damageBonus"
  | "additionalDamageBonus"
  | "maneuverDamage"
  | "shotDamage"
  | "chessSwapDamage"
  | "weakPointDamage"
  | "sixthSenseDamage"
  | "extraDie"
  | "followUpStrike";

type DieLocation = { pool: WarriorDicePool; index: number; grade: number };

export type WarriorDiceDetails =
{
  echo?: DieLocation & { faces: [number, number]; kept: number };
  preciseStrike?: {
    rank: PreciseStrikeRank;
    rerolls: (DieLocation & { before: number; after: number; kept: number })[];
  };
  zeal?: { dice: number; bonus: number };
  sureBlow?: DieLocation & { face: number; kept: number; criticalSuppressed: boolean };
  discardedWeapon?: { pool: WeaponSlot; index: number; grade: number; face: number };
  instinctiveAttack?: DieLocation & { rank: number; face: number };
};

type OffenseDie = DieLocation & { weapon?: WeaponOffense; copiedCritical?: WeaponOffense["critical"]; sureBlow?: true; fixedFace?: number };
type DieFaceRule = Pick<OffenseDie, "weapon" | "copiedCritical" | "grade" | "sureBlow" | "fixedFace">;
type RolledOffenseDie = OffenseDie & { face: number };

function dieLocation({ pool, index, grade }: OffenseDie): DieLocation
{
  return { pool, index, grade };
}

function criticalSuppressed(die: DieFaceRule, face: number): boolean
{
  return !!(die.weapon || die.copiedCritical) && (die.fixedFace !== undefined || (!!die.sureBlow && face <= die.grade));
}

function criticalDamage(die: DieFaceRule, face: number): number
{
  if (criticalSuppressed(die, face)) return 0;
  if (die.weapon) return calculateCriticalDamage(die.weapon, face);
  return die.copiedCritical ? calculateCriticalDamage({ grade: die.grade, critical: die.copiedCritical }, face) : 0;
}

function damageFace(die: DieFaceRule, face: number): number
{
  return die.sureBlow ? Math.max(face, die.grade) : face;
}

function damageFromFace(die: DieFaceRule, face: number): number
{
  return damageFace(die, face) + criticalDamage(die, face);
}

function faceDamageValues(die: DieFaceRule): number[]
{
  return Array.from({ length: Math.max(1, die.grade * 2) }, (_, index) => damageFromFace(die, index + 1));
}

type OffenseDice = { dice: OffenseDie[]; flatBonus: number };

export function offenseDice(
  offense: Offense, additions: readonly DamageSpec[], chessSwap?: ChessSwapPreparation,
): OffenseDice
{
  const dice: OffenseDie[] = [];
  function add(pool: WarriorDicePool, spec: DamageSpec, weapon?: WeaponOffense, offset = 0)
  {
    for (let index = 0; index < spec.amount; index++)
    {
      dice.push({ pool, index: offset + index, grade: spec.grade, ...(weapon && { weapon }) });
    }
  }

  add("leadingWeapon", offense.leadingWeapon, offense.leadingWeapon);
  if (offense.secondaryWeapon) add("secondaryWeapon", offense.secondaryWeapon, offense.secondaryWeapon);
  add("damageBonus", offense.damageBonus);
  if (offense.additionalDamageBonus) add("additionalDamageBonus", offense.additionalDamageBonus);

  let flatBonus = offense.damageBonus.bonus + (offense.additionalDamageBonus?.bonus ?? 0);
  let index = 0;
  for (const addition of additions)
  {
    const start = dice.length;
    add("maneuverDamage", addition, undefined, index);
    index += dice.length - start;
    flatBonus += addition.bonus;
  }
  index = 0;
  for (const addition of chessSwap?.additions ?? [])
  {
    add("chessSwapDamage", addition, undefined, index);
    index += addition.amount;
  }
  return { dice, flatBonus };
}

export function summarizeWarriorBlow(dice: readonly RolledOffenseDie[], flatBonus: number, legacyFollowUpStrike = false)
{
  let total = flatBonus;
  let criticalBonus = 0;
  const leadingRolls: [number, boolean][] = [];
  const secondaryRolls: [number, boolean][] = [];
  let weaponDice = 0;
  for (const die of dice)
  {
    const critical = criticalDamage(die, die.face);
    total += damageFace(die, die.face) + (die.weapon?.bonus ?? 0) + critical;
    criticalBonus += Math.max(0, critical);
    if (die.weapon) weaponDice++;
    // Placed dice and grade-zero damage have no natural face.
    if (die.fixedFace === undefined && (legacyFollowUpStrike || die.grade > 0))
    {
      if (die.pool === "leadingWeapon") leadingRolls.push([die.face, critical > 0]);
      if (die.pool === "secondaryWeapon") secondaryRolls.push([die.face, critical > 0]);
    }
  }
  return { total, criticalBonus, leadingRolls, secondaryRolls, weaponDice };
}

export function expectedEchoGain(grade: number, weapon?: WeaponOffense): number
{
  return expectedEchoFromFaces(faceDamageValues({ grade, weapon }));
}

function expectedEchoFromFaces(values: number[]): number
{
  const faces = values.length;
  // The higher face lands at index i in 2i + 1 equally likely pairs.
  return values.reduce((gain, value, index) => gain + (2 * index + 1 - faces) * value, 0) / (faces * faces);
}

export function selectEchoDie(dice: readonly OffenseDie[]): OffenseDie | undefined
{
  let best: OffenseDie | undefined;
  let bestGain = -Infinity;
  for (const die of dice)
  {
    if (die.grade <= 0) continue;
    const gain = die.copiedCritical ? expectedEchoFromFaces(faceDamageValues(die)) : expectedEchoGain(die.grade, die.weapon);
    if (gain <= bestGain) continue;
    best = die;
    bestGain = gain;
  }
  return best;
}

function bestSureBlow(dice: readonly OffenseDie[]): { die: OffenseDie; gain: number } | undefined
{
  let best: { die: OffenseDie; gain: number } | undefined;
  for (const die of dice)
  {
    if (die.grade <= 0) continue;
    const modified: OffenseDie = { ...die, sureBlow: true };
    const gain = faceDamageValues(die).reduce((sum, damage, index) =>
      sum + damageFromFace(modified, index + 1) - damage, 0) / (die.grade * 2);
    if (!best || gain > best.gain) best = { die, gain };
  }
  return best;
}

function extraDice(mods: readonly RollModifierEffect[]): OffenseDie[]
{
  const dice: OffenseDie[] = [];
  for (const mod of mods)
    if (mod.modifier === "extraDie") dice.push({ pool: "extraDie", index: dice.length, grade: Math.max(1, mod.grade ?? 3) });
  return dice;
}

export function expectedSureBlowGain(
  offense: Offense, additions: readonly DamageSpec[], mods: readonly RollModifierEffect[],
): number | undefined
{
  return bestSureBlow([...offenseDice(offense, additions).dice, ...extraDice(mods)])?.gain;
}

function bestInstinctiveDie(dice: readonly OffenseDie[], rank: number)
{
  let best: { die: OffenseDie; face: number; gain: number } | undefined;
  for (const die of dice)
  {
    if (die.grade <= 0) continue;
    const face = Math.min(die.grade + rank - 1, 2 * die.grade);
    // Both results keep the same weapon bonus. Average the face differences
    // directly so mathematically equal gains preserve pool order.
    const values = faceDamageValues(die);
    const gain = values.reduce((total, damage) => total + (face - damage), 0) / values.length;
    if (!best || gain > best.gain) best = { die, face, gain };
  }
  return best;
}

export function expectedInstinctiveAttackGain(
  offense: Offense, additions: readonly DamageSpec[], mods: readonly RollModifierEffect[], rank: number,
): number | undefined
{
  return bestInstinctiveDie([...offenseDice(offense, additions).dice, ...extraDice(mods)], rank)?.gain;
}

export function rollWarriorBlow(
  dice: readonly OffenseDie[], echoDie: OffenseDie | undefined, random: RandomSource, discardLowestWeapon?: WeaponSlot,
)
{
  let echo: WarriorDiceDetails["echo"];
  const rolledDice = dice.map(die =>
  {
    if (die.fixedFace !== undefined) return { ...die, face: die.fixedFace };
    const first = roll(die.grade, random);
    if (die !== echoDie) return { ...die, face: first };
    const second = roll(die.grade, random);
    const kept = Math.max(first, second);
    echo = { ...dieLocation(die), faces: [first, second], kept };
    return { ...die, face: kept };
  });

  const discardedWeapon = discardLowestWeapon ? discardLowestWeaponFace(rolledDice, discardLowestWeapon) : undefined;
  return { dice: rolledDice, echo, ...(discardedWeapon && { discardedWeapon }) };
}

function rerollGain(die: RolledOffenseDie): number
{
  const current = damageFromFace(die, die.face);
  const values = faceDamageValues(die);
  return values.reduce((sum, damage) => sum + damage - current, 0) / values.length;
}

export function preciseStrike(
  dice: RolledOffenseDie[],
  choice: PreciseStrikeChoice,
  random: RandomSource,
): WarriorDiceDetails["preciseStrike"]
{
  const profitable = dice
    .filter(die => die.grade > 0 && die.fixedFace === undefined)
    .map(die => ({ die, gain: rerollGain(die) }))
    .filter(({ gain }) => gain > 0);
  if (!profitable.length) return undefined;

  const rank = typeof choice === "function" ? choice(profitable.some(({ die }) => !die.weapon)) : choice;
  if (!rank) return undefined;

  const candidates = profitable
    .filter(({ die }) => rank !== 1 || !die.weapon)
    .sort((a, b) => b.gain - a.gain)
    .map(({ die }) => die);
  const selected = rank === 3
    ? [candidates.find(die => die.weapon), candidates.find(die => !die.weapon)]
      .filter((die): die is RolledOffenseDie => die !== undefined)
    : candidates.slice(0, rank === 4 ? 2 : 1);
  if (!selected.length) return undefined;

  const rerolls = selected.map(die =>
  {
    const before = die.face;
    const after = roll(die.grade, random);
    die.face = after;
    return { ...dieLocation(die), before, after, kept: after };
  });
  return { rank, rerolls };
}

export function zealBonus(dice: readonly RolledOffenseDie[]): WarriorDiceDetails["zeal"]
{
  const count = dice.filter(die => die.grade > 0).length;
  return count ? { dice: count, bonus: count } : undefined;
}

function discardLowestWeaponFace(dice: RolledOffenseDie[], pool: WeaponSlot): WarriorDiceDetails["discardedWeapon"]
{
  let index = -1;
  for (const [i, die] of dice.entries())
    if (die.pool === pool && (index < 0 || die.face < dice[index]!.face)) index = i;
  if (index < 0) return undefined;
  const [die] = dice.splice(index, 1);
  return { pool, index: die!.index, grade: die!.grade, face: die!.face };
}

// Preserve the legacy random stream when a warrior rule does not need the faces.
// Advantage selects a candidate before any optional reroll. A follow-up can only
// be triggered once, using the final weapon faces.
export function rollWarriorAttack(
  offense: Offense, random: RandomSource, mods: RollModifierEffect[], additions: readonly DamageSpec[],
  followUpRank: number | undefined, rules: WarriorDiceModifiers, discardLowestWeapon?: WeaponSlot,
  legacyFollowUpStrike = false,
  grantedDie?: Pick<DieLocation, "pool" | "index">,
  chessSwap?: ChessSwapPreparation,
  contestDieIndex?: number,
)
{
  const { dice, flatBonus } = offenseDice(offense, additions, chessSwap);
  const throatCut = rules.throatCutDie;
  const increased = rules.sixthSenseDie;
  if (increased?.pool === "sixthSenseDamage") dice.push({ ...increased });
  const phantom = throatCut && dice.find(die => die.pool === (throatCut.rollPool ?? throatCut.pool));
  if (phantom) phantom.copiedCritical = throatCut.critical;
  if (rules.phantomShotDieGrade)
    dice.push({ pool: "shotDamage", index: 0, grade: rules.phantomShotDieGrade });
  const removedDice = rules.weakPointDice ?? 0;
  for (let index = 0; index < removedDice; index++)
    dice.push({ pool: "weakPointDamage", index, grade: WEAK_POINT_GRADE });
  const placement = rules.placedShotWeapon;
  if (placement)
  {
    const die = dice.find(candidate => candidate.pool === placement.pool && candidate.index === placement.index);
    if (die) die.fixedFace = placement.face;
  }
  const extra = extraDice(mods);
  const allDice = [...dice, ...extra];
  const instinctiveRank = rules.instinctiveAttack;
  const fixed = instinctiveRank && bestInstinctiveDie(allDice, instinctiveRank);
  if (fixed) fixed.die.fixedFace = fixed.face;
  const sureDie = rules.sureBlow ? bestSureBlow(allDice)?.die : undefined;
  if (sureDie) sureDie.sureBlow = true;
  const echoDie = rules.echo ? selectEchoDie(placement ? allDice.filter(die => die.fixedFace === undefined) : allDice) : undefined;
  let blow = rollWarriorBlow(dice, echoDie, random, discardLowestWeapon);
  const advantage = mods.some(m => m.modifier === "advantage");
  if (advantage || mods.some(m => m.modifier === "disadvantage"))
  {
    const second = rollWarriorBlow(dice, echoDie, random, discardLowestWeapon);
    const firstTotal = summarizeWarriorBlow(blow.dice, flatBonus).total;
    const secondTotal = summarizeWarriorBlow(second.dice, flatBonus).total;
    if (advantage ? secondTotal > firstTotal : secondTotal < firstTotal) blow = second;
  }
  const extras = rollWarriorBlow(extra, echoDie, random);
  const retained = [...blow.dice, ...extras.dice];
  const echo = blow.echo ?? extras.echo;
  const preciseChoice = rules.preciseStrike;
  let reroll = preciseChoice ? preciseStrike(retained, preciseChoice, random) : undefined;
  const result = summarizeWarriorBlow(retained, flatBonus, legacyFollowUpStrike);
  const grade = followUpStrikeDamageGrade(followUpRank);
  const trigger = grade ? followUpStrikeTrigger(result.leadingRolls, result.secondaryRolls, legacyFollowUpStrike) : "none";
  let followUpStrike: FollowUpStrikeRoll | undefined;
  if (grade && trigger === "single")
  {
    const die: RolledOffenseDie = { pool: "followUpStrike", index: 0, grade, face: roll(grade, random) };
    // This damage die is eligible only if Precise Strike did not reroll the main blow.
    if (preciseChoice && !reroll) reroll = preciseStrike([die], preciseChoice, random);
    followUpStrike = { grade, roll: die.face };
    retained.push(die);
  }
  const zeal = rules.zeal ? zealBonus(retained) : undefined;
  const guaranteed = retained.find(die => die.sureBlow);
  const sureBlow = guaranteed && {
    ...dieLocation(guaranteed),
    face: guaranteed.face,
    kept: damageFace(guaranteed, guaranteed.face),
    criticalSuppressed: criticalSuppressed(guaranteed, guaranteed.face),
  };
  const instinctiveAttack = instinctiveRank && fixed && {
    ...dieLocation(fixed.die), rank: instinctiveRank, face: fixed.face,
  };
  const details: WarriorDiceDetails = {
    ...(instinctiveAttack && { instinctiveAttack }),
    ...(sureBlow && { sureBlow }),
    ...(echo && { echo }),
    ...(reroll && { preciseStrike: reroll }),
    ...(zeal && { zeal }),
    ...(blow.discardedWeapon && { discardedWeapon: blow.discardedWeapon }),
  };
  let swapReceipt: ChessSwapReceipt | undefined;
  if (chessSwap)
  {
    const phantomRolls = retained.filter(die => die.pool === "chessSwapDamage").map(die => damageFace(die, die.face));
    swapReceipt = { pools: chessSwap.pools, phantomRolls, phantomTotal: phantomRolls.reduce((sum, face) => sum + face, 0) };
  }
  const granted = grantedDie && retained.find(die => die.pool === grantedDie.pool && die.index === grantedDie.index);
  const contestDie = contestDieIndex !== undefined && retained.find(die => die.pool === "maneuverDamage" && die.index === contestDieIndex);
  const phantomShotDie = rules.phantomShotDieGrade && retained.find(die => die.pool === "shotDamage");
  const weakPoint: AssassinDiceReceipt["weakPoint"] = removedDice > 0 ? {
    grade: WEAK_POINT_GRADE, removedDice,
    faces: retained.filter(die => die.pool === "weakPointDamage").map(die => die.face),
  } : undefined;
  const scoredThroatCut = throatCut && retained.find(die => die.copiedCritical);
  const sixthSense = increased && retained.find(die => die.pool === increased.pool && die.index === increased.index);
  const resolvedCriticalImpact = rules.criticalChanges && criticalImpact(rules.criticalChanges, retained.flatMap(die =>
    (die.pool === "leadingWeapon" || die.pool === "secondaryWeapon") && !criticalSuppressed(die, die.face)
      ? [{ weapon: die.pool, grade: die.grade, face: die.face }] : []));
  const assassinDice: AssassinDiceReceipt | undefined = weakPoint || scoredThroatCut ? {
    ...(weakPoint && { weakPoint }),
    ...(throatCut && scoredThroatCut && { throatCut: {
      pool: throatCut.pool, weapon: throatCut.weapon, critical: throatCut.critical,
      face: scoredThroatCut.face, criticalDamage: criticalDamage(scoredThroatCut, scoredThroatCut.face),
    } }),
  } : undefined;
  return {
    total: result.total + (followUpStrike?.roll ?? 0) + (zeal?.bonus ?? 0),
    critical: result.criticalBonus > 0,
    criticalBonus: result.criticalBonus,
    rolledDice: retained.filter(die => die.grade > 0 && die.fixedFace === undefined).length,
    weaponDice: result.weaponDice,
    ...(swapReceipt && { chessSwap: swapReceipt }),
    ...(granted && { devilDamageRoll: damageFace(granted, granted.face) }),
    ...(contestDie && { contestDieFace: contestDie.face }),
    ...(phantomShotDie && { phantomShotDieFace: phantomShotDie.face }),
    ...(assassinDice && { assassinDice }),
    ...(resolvedCriticalImpact && { resolvedCriticalImpact }),
    ...(sixthSense && { sixthSenseFace: sixthSense.face }),
    ...(followUpStrike && { followUpStrike }),
    ...(trigger === "manual" && { followUpStrikePending: true as const }),
    ...((echo || reroll || zeal || sureBlow || blow.discardedWeapon || instinctiveAttack) && { warriorDice: details }),
  };
}
