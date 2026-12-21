/**
 * Damage application against a combatant's barrier + hp pools, plus the
 * defensive reduction model.
 *
 * RULES (source of truth: /rulebook → public/data/rulebook/system-walki.json,
 * sekcja "Defensywa"; see the plan, "Reguły walki z podręcznika"):
 *   - The damage CATEGORY (`DamageType`) selects which reduction layers apply:
 *     zwyczajne→full, blokowane→block, bezpośrednie→direct. śmiertelne /
 *     nieuchronne ignore resistance and reduction entirely.
 *   - Odporność (`resistance`) is subtracted first, for the first six eligible
 *     sources in a round. Excess goes to the remaining reduction layers.
 *   - Redukcja is spent in layer order. Excess goes to barrier, then HP.
 *   - śmiertelne additionally bypasses the barrier (np. trucizna).
 *   - Niewrażliwość (`immunity`) is NOT handled here: it removes attacker dice
 *     at attack-composition time (see rollOffense / resolveAttack).
 * All floored at 0.
 *
 * A single-source calculation can omit the round ledger.
 */

import type { Defense } from "@/domain/characters/combat/Defense";
import { calculateSelectedReduction, type ReductionType } from "@/domain/characters/combat/Defense";
import type { CombatantRuntime } from "@/domain/combat-lab/engine/CombatState";
import type { DamageType } from "@/domain/combat-lab/effects/Effect";

/** Eligible sources and spent reduction of one defender in one combat round. */
export type RoundDefense =
{
  sources: number;
  parry: number;
  dodge: number;
  block: number;
  armor: number;
  unique: number;
};

const RESISTANCE_SOURCE_LIMIT = 6;

export function createRoundDefense(): RoundDefense
{
  return { sources: 0, parry: 0, dodge: 0, block: 0, armor: 0, unique: 0 };
}

/** Map a damage category to the reduction layers it must pass through. */
export function reductionModeFor(damageType: DamageType): ReductionType
{
  switch (damageType)
  {
    case "zwyczajne":
      return "full";
    case "blokowane":
      return "block";
    case "bezpośrednie":
      return "direct";
    // śmiertelne / nieuchronne never reach here (they bypass reduction).
    default:
      return "direct";
  }
}

/** śmiertelne + nieuchronne ignore resistance and reduction. */
export function bypassesDefense(damageType: DamageType): boolean
{
  return damageType === "śmiertelne" || damageType === "nieuchronne";
}

/** Only śmiertelne bypasses the barrier pool. */
export function bypassesBarrier(damageType: DamageType): boolean
{
  return damageType === "śmiertelne";
}

/**
 * Apply damage multipliers (procent / mnożnik) to a post-reduction amount. Each
 * multiplier is folded sequentially with its own rounding; multipliers of the
 * same target thus compound. Default rounding is "up" (podręcznik). Floored ≥ 0.
 */
export function applyDamageMultipliers(
  amount: number,
  multipliers: { factor: number; rounding: "up" | "down" | "nearest" }[],
): number
{
  let value = amount;
  for (const m of multipliers)
  {
    const scaled = value * m.factor;
    value = m.rounding === "down" ? Math.floor(scaled) : m.rounding === "nearest" ? Math.round(scaled) : Math.ceil(scaled);
  }
  return Math.max(0, value);
}

/**
 * Halve the active guard layers (block/parry/dodge, floored) — the defensive
 * side of Oszołomienie (stagger). Armor/unique reduction and resistance are
 * unaffected. Returns a copy; the input is not mutated.
 */
export function halveGuards(defense: Defense): Defense
{
  return {
    ...defense,
    block: Math.floor(defense.block / 2),
    parry: Math.floor(defense.parry / 2),
    dodge: Math.floor(defense.dodge / 2),
  };
}

type DamageReduction =
{
  dealt: number;
  resistance: number;
  reduction: number;
};

function spendReduction(afterResistance: number, defense: Defense, mode: ReductionType, spent: RoundDefense): number
{
  // The rules allow either guard first. Spend parry first in deterministic
  // duels so a later parry penalty cannot erase unused dodge (or vice versa).
  const layers = [
    ["parry", mode === "full" ? defense.parry : 0],
    ["dodge", mode === "full" ? defense.dodge : 0],
    ["block", mode === "direct" ? 0 : defense.block],
    ["armor", defense.protection],
    ["unique", defense.bonus],
  ] as const;

  let capacity = 0;
  for (const [layer, value] of layers)
  {
    // Current stat values cap the remaining pool. A negative layer lowers the
    // total eligible reduction, but never refunds earlier absorption.
    capacity += value < 0 ? value : Math.max(0, value - spent[layer]);
  }
  const prevented = Math.min(afterResistance, Math.max(0, capacity));
  let remaining = prevented;
  for (const [layer, value] of layers)
  {
    const absorbed = Math.min(remaining, Math.max(0, value - spent[layer]));
    spent[layer] += absorbed;
    remaining -= absorbed;
  }
  return prevented;
}

/** Calculate damage and its breakdown, using round state when supplied. */
export function resolveDamageReduction(
  raw: number,
  defense: Defense | undefined,
  damageType: DamageType,
  defenseSpent?: RoundDefense,
): DamageReduction
{
  if (bypassesDefense(damageType))
    return { dealt: Math.max(0, Math.round(raw)), resistance: 0, reduction: 0 };

  if (defenseSpent && raw > 0) defenseSpent.sources++;
  if (!defense)
    return { dealt: Math.max(0, Math.round(raw)), resistance: 0, reduction: 0 };

  const mode = reductionModeFor(damageType);
  const resistanceCapacity = Math.max(0, defense.resistance);
  if (!defenseSpent)
  {
    const reduction = calculateSelectedReduction(defense, mode);
    const afterResistance = raw - resistanceCapacity;
    return {
      dealt: afterResistance <= 0 ? 0 : Math.max(0, Math.round(afterResistance - reduction)),
      resistance: resistanceCapacity,
      reduction,
    };
  }

  if (raw <= 0) return { dealt: 0, resistance: 0, reduction: 0 };
  const resistance = defenseSpent.sources <= RESISTANCE_SOURCE_LIMIT ? Math.min(raw, resistanceCapacity) : 0;
  const afterResistance = raw - resistance;
  const reduction = afterResistance > 0 ? spendReduction(afterResistance, defense, mode, defenseSpent) : 0;
  return { dealt: Math.round(afterResistance - reduction), resistance, reduction };
}

/** Reduce one source of damage. Supplying a ledger consumes the current round's defense. */
export function reduceDamage(
  raw: number,
  defense: Defense | undefined,
  damageType: DamageType,
  defenseSpent?: RoundDefense,
): number
{
  return resolveDamageReduction(raw, defense, damageType, defenseSpent).dealt;
}

/**
 * Subtract damage from a runtime, consuming the barrier pool first (unless
 * bypassed), then hp. Mutates the runtime and returns the hp remaining.
 */
export function dealDamage(runtime: CombatantRuntime, amount: number, bypassBarrier = false): number
{
  let remaining = Math.max(0, Math.round(amount));

  if (!bypassBarrier && runtime.barrier > 0 && remaining > 0)
  {
    const absorbed = Math.min(runtime.barrier, remaining);
    runtime.barrier -= absorbed;
    remaining -= absorbed;
  }

  runtime.currentHp -= remaining;
  return runtime.currentHp;
}

/** Heal a runtime up to its max hp. Mutates and returns the new hp. */
export function healDamage(runtime: CombatantRuntime, amount: number): number
{
  runtime.currentHp = Math.min(runtime.snapshot.maxHp, runtime.currentHp + Math.max(0, Math.round(amount)));
  return runtime.currentHp;
}
