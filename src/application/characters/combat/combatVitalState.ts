import type { Character } from "@/domain/characters/Character";
import { calculateTotalHealthForCharacter } from "@/domain/characters/combat/Health";

export type VitalTotals = { hp: number; barrier: number };
export type VitalPool = { base: number; balance: number; increase: number; damageTaken: number };
export type CombatVitalState = { hp: VitalPool; barrier: VitalPool; turnsAtOrBelowZero: number };

export function combatVitalBases(character: Character): VitalTotals
{
  return { hp: calculateTotalHealthForCharacter(character), barrier: Math.max(0, character.health.barrier) };
}

function fullPool(base: number): VitalPool
{
  return { base, balance: base, increase: 0, damageTaken: 0 };
}

export function createCombatVitals(bases: VitalTotals): CombatVitalState
{
  return {
    hp: fullPool(bases.hp),
    barrier: fullPool(bases.barrier),
    turnsAtOrBelowZero: 0,
  };
}

export function barrierAvailable(pool: VitalPool): number
{
  return Math.max(0, pool.balance);
}

function adjustPool(pool: VitalPool, previous: number, value: number): VitalPool
{
  if (value === previous) return pool;

  const delta = value - previous;
  return {
    ...pool,
    balance: value,
    increase: pool.increase + Math.max(0, delta),
    damageTaken: pool.damageTaken + Math.max(0, -delta),
  };
}

export function applyCombatVitals(state: CombatVitalState, next: VitalTotals, reset?: keyof VitalTotals): CombatVitalState
{
  const hp = reset === "hp" ? fullPool(state.hp.base) : adjustPool(state.hp, state.hp.balance, next.hp);
  return {
    hp,
    barrier: reset === "barrier" ? fullPool(state.barrier.base) : adjustPool(state.barrier, barrierAvailable(state.barrier), Math.max(0, next.barrier)),
    turnsAtOrBelowZero: hp.balance > 0 ? 0 : state.turnsAtOrBelowZero,
  };
}

export function rebaseCombatVitals(state: CombatVitalState, bases: VitalTotals, preserveValues = false): CombatVitalState
{
  const hp = preserveValues ? state.hp.balance : state.hp.balance + (bases.hp - state.hp.base);
  // A temporary loss of capacity must not refund barrier already spent.
  const barrier = preserveValues ? state.barrier.balance : state.barrier.balance + (bases.barrier - state.barrier.base);
  return {
    hp: { ...state.hp, base: bases.hp, balance: hp },
    barrier: { ...state.barrier, base: bases.barrier, balance: barrier },
    turnsAtOrBelowZero: hp > 0 ? 0 : state.turnsAtOrBelowZero,
  };
}
