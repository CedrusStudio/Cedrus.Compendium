/**
 * Shared expected-value helpers for policies. Kept in their own module so both
 * the damage-only greedy policy and the richer value policy can use them without
 * an import cycle.
 */

import type { prepareDamageDice } from "../rollOffense";
import type { Effect, DamageSpec } from "@/domain/combat-lab/effects/Effect";
import { expectedDie, expectedWeaponDie, type Offense } from "@/domain/characters/combat/Offense";
import { WEAK_POINT_GRADE } from "../assassinDice";

export function expectedDamageSpec(spec: DamageSpec): number
{
  return spec.amount * expectedDie(spec.grade) + spec.bonus;
}

export function expectedOffenseDamage(offense: Offense): number
{
  let total = offense.leadingWeapon.amount * expectedWeaponDie(offense.leadingWeapon);
  if (offense.secondaryWeapon) total += offense.secondaryWeapon.amount * expectedWeaponDie(offense.secondaryWeapon);
  total += expectedDamageSpec(offense.damageBonus);
  if (offense.additionalDamageBonus) total += expectedDamageSpec(offense.additionalDamageBonus);
  return total;
}

/** All surviving additions are part of the same blow, including late and spectral dice. */
export function expectedPreparedDamage(prepared: ReturnType<typeof prepareDamageDice>): number
{
  const { sixthSenseDie, weakPointDice, throatCutDie } = prepared.assassinRolls ?? {};
  const throatCutGrade = throatCutDie?.rollPool === "sixthSenseDamage" ? sixthSenseDie?.grade
    : throatCutDie && prepared.offense[throatCutDie.pool]?.grade;
  const throatCutCritical = throatCutDie && throatCutGrade
    ? expectedWeaponDie({ amount: 1, grade: throatCutGrade, isPhantom: true, bonus: 0, critical: throatCutDie.critical }) - expectedDie(throatCutGrade)
    : 0;
  const splitDamage = sixthSenseDie?.pool === "sixthSenseDamage" ? expectedDie(sixthSenseDie.grade) : 0;
  return expectedOffenseDamage(prepared.offense)
    + prepared.additions.reduce((sum, item) => sum + expectedDamageSpec(item), 0)
    + (prepared.chessSwap?.additions.reduce((sum, item) => sum + expectedDamageSpec(item), 0) ?? 0)
    + prepared.survivors.reduce((sum, mod) => sum + (mod.modifier === "extraDie" ? expectedDie(Math.max(1, mod.grade ?? 3)) : 0), 0)
    + splitDamage + (weakPointDice ?? 0) * expectedDie(WEAK_POINT_GRADE) + throatCutCritical;
}

/** Expected DIRECT damage a maneuver's effects produce (chance-weighted). */
export function expectedEffectDamage(effects: Effect[]): number
{
  let total = 0;
  for (const effect of effects)
  {
    if (effect.type === "damage") total += expectedDamageSpec(effect.damage);
    else if (effect.type === "status" && effect.tick) total += expectedDamageSpec(effect.tick.damage) * Math.max(1, effect.duration);
    else if (effect.type === "chance") total += (effect.chance / 100) * expectedEffectDamage(effect.then);
  }
  return total;
}
