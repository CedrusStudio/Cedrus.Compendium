import { calculateSelectedReduction, type Defense, type ReductionType } from "./Defense";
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
  /** Spendable extra unique reduction, separate from the regular defensive profile. */
  temporaryUnique?: number;
};

export const RESISTANCE_SOURCE_LIMIT = 6;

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

type DamageReduction =
{
  dealt: number;
  resistance: number;
  reduction: number;
  temporaryReduction?: number;
};

function reductionLayers(defense: Defense, mode: ReductionType)
{
  // The rules allow either guard first. Spend parry first in deterministic
  // duels so a later parry penalty cannot erase unused dodge (or vice versa).
  return [
    ["parry", mode === "full" ? defense.parry : 0],
    ["dodge", mode === "full" ? defense.dodge : 0],
    ["block", mode === "direct" ? 0 : defense.block],
    ["armor", defense.protection],
    ["unique", defense.bonus],
  ] as const;
}

export function remainingDefense(defense: Defense, spent: RoundDefense): Defense
{
  return {
    ...defense,
    parry: remainingLayer(defense.parry, spent.parry),
    dodge: remainingLayer(defense.dodge, spent.dodge),
    block: remainingLayer(defense.block, spent.block),
    protection: remainingLayer(defense.protection, spent.armor),
    bonus: remainingLayer(defense.bonus, spent.unique),
  };
}

function remainingLayer(value: number, spent: number): number
{
  return value < 0 ? value : Math.max(0, value - spent);
}

function spendReduction(afterResistance: number, defense: Defense | undefined, mode: ReductionType, spent: RoundDefense): number
{
  const layers = defense ? reductionLayers(remainingDefense(defense, spent), mode) : [];
  let capacity = 0;
  for (const [, value] of layers) capacity += value;
  const prevented = Math.min(afterResistance, Math.max(0, capacity));
  let remaining = prevented;
  for (const [layer, value] of layers)
  {
    const absorbed = Math.min(remaining, Math.max(0, value));
    spent[layer] += absorbed;
    remaining -= absorbed;
  }
  const availableExtra = spent.temporaryUnique ?? 0;
  const extraCapacity = Math.max(0, capacity + availableExtra) - Math.max(0, capacity);
  const extra = Math.min(afterResistance - prevented, extraCapacity);
  if (extra > 0) spent.temporaryUnique = availableExtra - extra;
  return prevented + extra;
}

/** Spend one-hit reduction after resistance and before the regular layers. */
export function resolveDamageReduction(
  raw: number,
  defense: Defense | undefined,
  damageType: DamageType,
  defenseSpent?: RoundDefense,
  temporaryReductionCapacity = 0,
): DamageReduction
{
  if (bypassesDefense(damageType))
    return { dealt: Math.max(0, Math.round(raw)), resistance: 0, reduction: 0 };

  if (defenseSpent && raw > 0) defenseSpent.sources++;
  if (!defense && !temporaryReductionCapacity && !defenseSpent?.temporaryUnique)
    return { dealt: Math.max(0, Math.round(raw)), resistance: 0, reduction: 0 };

  const mode = reductionModeFor(damageType);
  const resistanceCapacity = Math.max(0, defense?.resistance ?? 0);
  if (!defenseSpent)
  {
    const afterResistance = raw - resistanceCapacity;
    const temporaryReduction = Math.min(Math.max(0, afterResistance), temporaryReductionCapacity);
    const afterTemporary = afterResistance - temporaryReduction;
    const regularReduction = defense ? calculateSelectedReduction(defense, mode) : 0;
    return {
      dealt: afterTemporary <= 0 ? 0 : Math.max(0, Math.round(afterTemporary - regularReduction)),
      resistance: resistanceCapacity,
      reduction: temporaryReduction + regularReduction,
      ...(temporaryReduction && { temporaryReduction }),
    };
  }

  if (raw <= 0) return { dealt: 0, resistance: 0, reduction: 0 };
  const resistance = defenseSpent.sources <= RESISTANCE_SOURCE_LIMIT ? Math.min(raw, resistanceCapacity) : 0;
  const afterResistance = raw - resistance;
  const temporaryReduction = Math.min(afterResistance, temporaryReductionCapacity);
  const afterTemporary = afterResistance - temporaryReduction;
  const regularReduction = afterTemporary > 0 ? spendReduction(afterTemporary, defense, mode, defenseSpent) : 0;
  return {
    dealt: Math.round(afterTemporary - regularReduction), resistance, reduction: temporaryReduction + regularReduction,
    ...(temporaryReduction && { temporaryReduction }),
  };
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

/** Disable only the layers that require an active defender. */
export function disableGuards(defense: Defense): Defense
{
  return { ...defense, block: 0, parry: 0, dodge: 0 };
}

/** Remove up to the bonus damage caused by critical dice before other defenses. */
export function applyCriticalDamageReduction(raw: number, criticalBonus: number, reduction: number): number
{
  const damage = Math.max(0, raw);
  return damage - Math.min(damage, Math.max(0, criticalBonus), Math.max(0, reduction));
}
