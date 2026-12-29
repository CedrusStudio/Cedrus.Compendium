/**
 * Resolve a basic MELEE weapon attack: roll the attacker's offense, reduce by
 * the defender's defense. The caller applies HP changes and logs. Randomness
 * is injected, and an optional ledger tracks spent defense for the round.
 *
 * Rulebook: melee has NO to-hit roll — you roll damage dice (after the
 * defender's Niewrażliwość removes dice) and subtract reduction. Dodge/parry are
 * damage reduction, not a miss chance. Melee deals "zwyczajne" damage → full
 * reduction.
 */

import { duelDefenseReceipt, type DuelDefenseModifiers, type DuelDefenseReceipt } from "./duelDefense";
import type { ChessSwapReceipt } from "./chessSwap";
import { suppressAssassinCriticals, type AssassinAttackModifiers, type AssassinDiceReceipt } from "./assassinDice";
import type { WarriorDiceDetails, WarriorDiceModifiers } from "./warriorDice";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { FocusContribution } from "@/domain/characters/combat/warriorPerks";
import type { FollowUpStrikeRoll } from "@/domain/characters/combat/followUpStrike";
import { focusContribution, selectDefaultOffense } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { isUnarmedAttack } from "./unarmed";
import { armedAdvantage, extraWeapon, withProfileDie, type AdvantagePool } from "./warriorTactics";
import { prepareWarriorMeleeOffense, type WarriorMeleeModifier } from "./warriorMeleeOffense";
import { SNAKE_MOVE_CRITICAL, withSnakeMove } from "./snakeMove";
import { applyStaggerToOffense, stripCritical, type WeaponSlot } from "@/domain/characters/combat/Offense";
import { applyCriticalDamageReduction } from "@/domain/characters/combat/DefenseResolution";
import { rollMeleeDamage, type ContestDamageDie, type ContestDieReceipt } from "@/domain/combat-lab/engine/rollOffense";
import { resolveDamageReduction, type RoundDefense } from "@/domain/combat-lab/engine/damage";
import type { RollModifierEffect } from "@/domain/combat-lab/effects/Effect";
import { effectiveOffense, defenseForHit, unarmedDamageAdjustment, unarmedParryAdjustment } from "@/domain/combat-lab/engine/buffs";
import type { BuffProfile } from "@/domain/characters/buffs/BuffProfile";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";
import {
  rendBonus, resolveAntiCleave, selectDevilDamageDie,
  type AntiCleaveReceipt, type DevilDamageReceipt, type RendReceipt,
} from "./bestiaryDamage";

/** How the raw roll was reduced — surfaced in the Replay so the numbers are legible. */
export type ReductionBreakdown =
{
  /** Odporność subtracted first. */
  resistance: number;
  /** Redukcja (block/parry/dodge/armor per category). */
  reduction: number;
  /** Niewrażliwość — dice removed from the attack before rolling. */
  immunityDice: number;
  criticalReduction?: number;
  temporaryReduction?: number;
};

export type AttackResolution = DuelDefenseReceipt &
{
  raw: number;
  reduced: number;
  dealt: number;
  critical: boolean;
  breakdown: ReductionBreakdown;
  weaponFocus?: FocusContribution;
  warriorDice?: WarriorDiceDetails;
  chessSwap?: ChessSwapReceipt;
  assassinDice?: AssassinDiceReceipt;
  snakeMove?: typeof SNAKE_MOVE_CRITICAL;
  followUpStrike?: FollowUpStrikeRoll;
  followUpStrikePending?: true;
  proneWeapon?: WeaponSlot;
  advantageDie?: AdvantagePool;
  martialDamage?: number;
  contestDie?: ContestDieReceipt;
  martialParry?: number;
  cleaveBonus?: number;
  rend?: RendReceipt;
  devilPunishment?: DevilDamageReceipt;
  antiCleave?: AntiCleaveReceipt;
};

export type AttackModifiers = DuelDefenseModifiers &
{
  /** Attacker is staggered → one fewer weapon die. */
  attackerStaggered?: boolean;
  /** Defender is staggered → half block/parry/dodge. */
  defenderStaggered?: boolean;
  disabledGuards?: boolean;
  defenderProne?: boolean;
  defenderIncapacitated?: boolean;
  knightWeapon?: WeaponSlot;
  cleave?: boolean;
  rend?: boolean;
  devilPunishment?: boolean;
  antiCleaveId?: string;
  /** Active buff/debuff profiles on the attacker (raise the offense). */
  attackerBuffs?: BuffProfile[];
  /** Active buff/debuff profiles on the defender (raise/lower the defense). */
  defenderBuffs?: BuffProfile[];
  /** Optional ledger shared by all damage sources against this defender this round. */
  defenseSpent?: RoundDefense;
  /** Roll modifiers (T2b) queued for this attack (advantage / extra die …). */
  rollMods?: RollModifierEffect[];
  legacyW16?: boolean;
  legacyFollowUpStrike?: boolean;
  warriorDice?: WarriorDiceModifiers;
  chessSwap?: boolean;
  meleeManeuver?: WarriorMeleeModifier;
  snakeMove?: boolean;
  assassinDice?: AssassinAttackModifiers;
  /** A flat modifier on this physical hit, applied once before defense. */
  damageDelta?: number;
  contestDamageDie?: ContestDamageDie;
  contestDamageType?: "bezpośrednie";
  temporaryReductionCapacity?: number;
  /** Attacker's crits are suppressed this attack ("nie można zadać krytyka"). */
  suppressCrit?: boolean;
};

/** Build the weapon and damage pools before the defender's immunity is applied. */
export function prepareMeleeOffense(
  attacker: CombatantSnapshot, defender: CombatantSnapshot | undefined,
  modifiers: Pick<AttackModifiers, "attackerBuffs" | "knightWeapon" | "defenderIncapacitated" | "defenderProne" | "attackerStaggered" | "suppressCrit" | "snakeMove">,
)
{
  const baseOffense = selectDefaultOffense(attacker);
  if (!baseOffense) return undefined;

  let buffedOffense = effectiveOffense(baseOffense, modifiers.attackerBuffs ?? []);
  const snakeMove = attacker.attackKind === "melee" && modifiers.snakeMove && !modifiers.attackerStaggered && !modifiers.suppressCrit;
  if (snakeMove) buffedOffense = withSnakeMove(buffedOffense);
  if (modifiers.knightWeapon) buffedOffense = withProfileDie(buffedOffense, modifiers.knightWeapon);
  const unarmed = isUnarmedAttack(attacker);
  const advantageDie = attacker.attackKind === "melee" && !unarmed &&
    ((defender && isUnarmedAttack(defender)) || modifiers.defenderIncapacitated)
    ? armedAdvantage(buffedOffense, attacker.unarmedAdvantage) : undefined;
  if (advantageDie) buffedOffense = withProfileDie(buffedOffense, advantageDie);
  const proneWeapon = modifiers.defenderProne ? extraWeapon(buffedOffense) : undefined;
  if (proneWeapon) buffedOffense = withProfileDie(buffedOffense, proneWeapon);
  const offense = modifiers.attackerStaggered ? applyStaggerToOffense(buffedOffense)
    : modifiers.suppressCrit ? stripCritical(buffedOffense) : buffedOffense;
  return { baseOffense, offense, unarmed, advantageDie, proneWeapon, snakeMove };
}

/**
 * Roll `attacker`'s default offense against `defender`'s default defense (melee,
 * "zwyczajne" damage). Stagger modifiers adjust dice / guards per rulebook.
 */
export function resolveAttack(
  attacker: CombatantSnapshot,
  defender: CombatantSnapshot,
  random: RandomSource,
  modifiers: AttackModifiers = {},
): AttackResolution
{
  const prepared = prepareMeleeOffense(attacker, defender, modifiers);
  if (!prepared)
    return { raw: 0, reduced: 0, dealt: 0, critical: false, breakdown: { resistance: 0, reduction: 0, immunityDice: 0 } };

  const { baseOffense, offense, unarmed, advantageDie, proneWeapon, snakeMove } = prepared;
  const profiles = modifiers.defenderBuffs ?? [];
  const defense = defenseForHit(defender, profiles, !!modifiers.defenderStaggered, modifiers.disabledGuards, modifiers.defenderProne, unarmed);
  const martialParry = !modifiers.disabledGuards && unarmedParryAdjustment(defender, profiles, unarmed);
  const martialDamage = unarmedDamageAdjustment(attacker, modifiers.attackerBuffs ?? []);
  const followUpStrikeRank = attacker.attackKind === "melee" ? attacker.followUpStrike : undefined;
  const pending = prepareWarriorMeleeOffense(offense, modifiers.meleeManeuver);
  const devilDie = modifiers.devilPunishment && attacker.attackKind === "melee"
    ? selectDevilDamageDie(pending.offense, attacker.devilPool) : undefined;
  const rolled = rollMeleeDamage(
    pending.offense, defense?.immunity ?? 0, random, modifiers.rollMods ?? [], followUpStrikeRank,
    modifiers.warriorDice, modifiers.legacyW16, pending.discardLowestWeapon, modifiers.legacyFollowUpStrike,
    devilDie, attacker.attackKind === "melee" && !unarmed && modifiers.chessSwap, modifiers.contestDamageDie,
    modifiers.deflected ? { preferred: attacker.deflectedWeapon } : undefined,
    modifiers.attackerStaggered || modifiers.suppressCrit ? suppressAssassinCriticals(modifiers.assassinDice) : modifiers.assassinDice,
  );
  const adjustment = (modifiers.damageDelta ?? 0) + martialDamage;
  const beforeBonus = adjustment || modifiers.cleave || modifiers.rend ? Math.max(0, rolled.total + adjustment) : rolled.total;
  const cleaveBonus = modifiers.cleave && attacker.attackKind === "melee" ? Math.floor(beforeBonus / 10) : undefined;
  const rend = modifiers.rend && attacker.attackKind === "melee" ? { before: beforeBonus, bonus: rendBonus(beforeBonus) } : undefined;
  const raw = beforeBonus + (cleaveBonus ?? 0) + (rend?.bonus ?? 0);
  const damageType = modifiers.contestDamageType ?? "zwyczajne";
  const antiCleave = resolveAntiCleave(raw, damageType, modifiers.antiCleaveId);
  const beforeCritical = raw - (antiCleave?.reduction ?? 0);
  const afterCritical = applyCriticalDamageReduction(beforeCritical, rolled.criticalBonus, defender.criticalReduction ?? 0);
  const { dealt, resistance, reduction, temporaryReduction } = resolveDamageReduction(
    afterCritical, defense, damageType, modifiers.defenseSpent,
    (modifiers.temporaryReductionCapacity ?? 0) + (modifiers.antiZeal ? rolled.rolledDice : 0),
  );

  return {
    raw,
    ...(modifiers.contestDamageDie && { contestDie: {
      grade: modifiers.contestDamageDie.grade, bonus: modifiers.contestDamageDie.bonus, isPhantom: modifiers.contestDamageDie.isPhantom,
      ...(rolled.contestDieFace !== undefined && { roll: rolled.contestDieFace }),
    } }),
    reduced: raw - dealt,
    ...(cleaveBonus !== undefined && { cleaveBonus }),
    ...(rend && { rend }),
    ...(devilDie && { devilPunishment: {
      ...devilDie,
      ...(rolled.devilDamageRoll !== undefined && { roll: rolled.devilDamageRoll }),
    } }),
    ...(antiCleave && { antiCleave }),
    ...duelDefenseReceipt(rolled.deflectedWeapon, modifiers.antiZeal, rolled.rolledDice, temporaryReduction, modifiers.temporaryReductionCapacity),
    ...(proneWeapon && { proneWeapon }),
    ...(advantageDie && { advantageDie }),
    ...(martialParry && { martialParry }),
    ...(martialDamage && { martialDamage }),
    ...(rolled.chessSwap && { chessSwap: rolled.chessSwap }),
    ...(rolled.assassinDice && { assassinDice: rolled.assassinDice }),
    ...(rolled.warriorDice && { warriorDice: rolled.warriorDice }),
    ...(snakeMove && rolled.weaponDice > 0 && { snakeMove: SNAKE_MOVE_CRITICAL }),
    dealt,
    critical: rolled.critical,
    weaponFocus: focusContribution(attacker, baseOffense.id, rolled.weaponDice),
    ...(rolled.followUpStrike && { followUpStrike: rolled.followUpStrike }),
    ...(rolled.followUpStrikePending && { followUpStrikePending: rolled.followUpStrikePending }),
    breakdown: {
      resistance,
      reduction,
      immunityDice: rolled.removedDice,
      ...(afterCritical < beforeCritical && { criticalReduction: beforeCritical - afterCritical }),
      ...(temporaryReduction && { temporaryReduction }),
    },
  };
}
