/**
 * Shared expected-value helpers for policies. Kept in their own module so both
 * the damage-only greedy policy and the richer value policy can use them without
 * an import cycle.
 */

import type { prepareDamageDice } from "../rollOffense";
import type { Effect, DamageSpec } from "@/domain/combat-lab/effects/Effect";
import { expectedDie, expectedWeaponDie, type Offense, type WeaponOffense } from "@/domain/characters/combat/Offense";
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

type PreparedDamage = ReturnType<typeof prepareDamageDice>;

function copiedCriticalDie(prepared: PreparedDamage): WeaponOffense | undefined
{
  const { sixthSenseDie, throatCutDie } = prepared.assassinRolls ?? {};
  const throatCutGrade = throatCutDie?.rollPool === "sixthSenseDamage" ? sixthSenseDie?.grade
    : throatCutDie && prepared.offense[throatCutDie.pool]?.grade;
  if (throatCutDie && throatCutGrade)
    return { amount: 1, grade: throatCutGrade, isPhantom: true, bonus: 0, critical: throatCutDie.critical };
}

/** Find the average part of the critical bonus absorbed by the cap shared by all dice in the blow. */
export function expectedCriticalReduction(prepared: PreparedDamage, cap: number): number
{
  if (cap <= 0) return 0;
  let distribution = new Map<number, number>([[0, 1]]);
  const { leadingWeapon, secondaryWeapon } = prepared.offense;
  for (const weapon of [leadingWeapon, secondaryWeapon, copiedCriticalDie(prepared)])
  {
    if (!weapon?.amount || weapon.critical.power <= 0) continue;
    const faces = Math.max(1, weapon.grade * 2);
    const chance = Math.min(1, Math.max(0, (Math.floor(weapon.critical.range) + 1) / faces));
    if (!chance) continue;
    for (let die = 0; die < weapon.amount; die++)
    {
      const next = new Map<number, number>();
      for (const [amount, probability] of distribution)
      {
        const absorbed = Math.min(cap, amount + weapon.critical.power);
        if (chance < 1) next.set(amount, (next.get(amount) ?? 0) + probability * (1 - chance));
        next.set(absorbed, (next.get(absorbed) ?? 0) + probability * chance);
      }
      distribution = next;
    }
  }
  return [...distribution].reduce((mean, [amount, probability]) => mean + amount * probability, 0);
}

/** All surviving additions are part of the same blow, including late and spectral dice. */
export function expectedPreparedDamage(prepared: PreparedDamage, criticalReduction = 0): number
{
  const { sixthSenseDie, weakPointDice } = prepared.assassinRolls ?? {};
  const copied = copiedCriticalDie(prepared);
  const throatCutCritical = copied ? expectedWeaponDie(copied) - expectedDie(copied.grade) : 0;
  const splitDamage = sixthSenseDie?.pool === "sixthSenseDamage" ? expectedDie(sixthSenseDie.grade) : 0;
  return expectedOffenseDamage(prepared.offense)
    + prepared.additions.reduce((sum, item) => sum + expectedDamageSpec(item), 0)
    + (prepared.chessSwap?.additions.reduce((sum, item) => sum + expectedDamageSpec(item), 0) ?? 0)
    + prepared.survivors.reduce((sum, mod) => sum + (mod.modifier === "extraDie" ? expectedDie(Math.max(1, mod.grade ?? 3)) : 0), 0)
    + splitDamage + (weakPointDice ?? 0) * expectedDie(WEAK_POINT_GRADE) + throatCutCritical
    - expectedCriticalReduction(prepared, criticalReduction);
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
