import type { Defense } from "@/domain/characters/combat/Defense";
import {
  applyCriticalDamageReduction,
  createRoundDefense,
  remainingDefense,
  RESISTANCE_SOURCE_LIMIT,
  resolveDamageReduction,
  type RoundDefense,
} from "@/domain/characters/combat/DefenseResolution";
import { splitHealthDamage } from "@/domain/characters/combat/Health";
import { createRng, type Rng } from "../rng/Rng";

export const SWEEPING_STRIKE_MIN_TARGETS = 2;
export const SWEEPING_STRIKE_RANKS = [1, 2, 3] as const;
export type SweepingStrikeRank = typeof SWEEPING_STRIKE_RANKS[number];
export const SWEEPING_STRIKE_SEED_MAX = 0xffffffff;

export class SweepingStrikeOverflowError extends RangeError {}

export type SweepingStrikeDie = {
  face: number;
  bonus: number;
  critical: number;
  phantom: boolean;
};

export type SweepingStrikeTarget = {
  defense: Pick<Defense, "immunity" | "resistance" | "parry" | "dodge" | "block" | "protection" | "bonus">;
  criticalReduction: number;
  spent?: Readonly<RoundDefense>;
  barrier: number;
  hp: number;
};

export type SweepingStrikeInput = {
  rank: SweepingStrikeRank;
  seed: number;
  dice: readonly SweepingStrikeDie[];
  flatBonus: number;
  targets: readonly SweepingStrikeTarget[];
};

export type SweepingStrikeDamage = {
  /** Positions in the original dice pool, zero-based. */
  removedDice: readonly number[];
  keptBonus: number;
  keptCritical: number;
  criticalReduction: number;
  rawDamage: number;
  damage: number;
  resistance: number;
  reduction: number;
  barrierLoss: number;
  barrierRemaining: number;
  hpLoss: number;
  hpRemaining: number;
};

export function sweepingStrikeTargetLimit(rank: SweepingStrikeRank): number
{
  return rank + 1;
}

function sampleDice(candidates: readonly number[], count: number, random: Rng): number[]
{
  const available = [...candidates];
  const removed: number[] = [];
  while (removed.length < count && available.length > 0)
  {
    const [index] = available.splice(random.nextInt(available.length), 1);
    removed.push(index!);
  }
  return removed;
}

function addExactly(sum: number, value: number): number
{
  const result = sum + value;
  if (!Number.isSafeInteger(result)) throw new SweepingStrikeOverflowError("Sweeping Strike exceeds the safe integer range.");
  return result;
}

function checkDefenseCapacity(defense: Defense, spent: RoundDefense)
{
  const { parry, dodge, block, protection, bonus } = remainingDefense(defense, spent);
  const layers = [parry, dodge, block, protection, bonus];
  // Bound the partial sums in either guard order, even when some layers are penalties.
  layers.filter(value => value > 0).reduce(addExactly, 0);
  layers.filter(value => value < 0).reduce(addExactly, 0);
}

function resolveTarget(
  target: SweepingStrikeTarget,
  dice: readonly SweepingStrikeDie[],
  flatBonus: number,
  removedDice: readonly number[],
): SweepingStrikeDamage
{
  const kept = dice.filter((_, position) => !removedDice.includes(position));
  let total = flatBonus;
  let keptBonus = 0;
  let keptCritical = 0;
  let positiveCritical = 0;
  for (const die of kept)
  {
    total = [die.face, die.bonus, die.critical].reduce(addExactly, total);
    keptBonus = addExactly(keptBonus, die.bonus);
    keptCritical = addExactly(keptCritical, die.critical);
    positiveCritical = addExactly(positiveCritical, Math.max(0, die.critical));
  }
  const rawDamage = Math.max(0, total);
  const damage = applyCriticalDamageReduction(rawDamage, positiveCritical, target.criticalReduction);
  const defense: Defense = { ...target.defense, id: "", name: "" };
  const spent = target.spent ? { ...target.spent } : createRoundDefense();
  spent.sources = Math.min(spent.sources, RESISTANCE_SOURCE_LIMIT);
  checkDefenseCapacity(defense, spent);
  const { dealt, resistance, reduction } = resolveDamageReduction(damage, defense, "zwyczajne", spent);
  const { barrierLoss, hpLoss: beforeHalving } = splitHealthDamage(dealt, target.barrier);
  const hpLoss = Math.floor(beforeHalving / 2);
  return {
    removedDice,
    keptBonus,
    keptCritical,
    criticalReduction: rawDamage - damage,
    rawDamage,
    damage,
    resistance,
    reduction,
    barrierLoss,
    barrierRemaining: target.barrier - barrierLoss,
    hpLoss,
    hpRemaining: addExactly(target.hp, -hpLoss),
  };
}

function isNonnegativeInteger(value: number): boolean
{
  return Number.isSafeInteger(value) && value >= 0;
}

function validTarget(target: SweepingStrikeTarget): boolean
{
  return Number.isSafeInteger(target.hp)
    && [target.barrier, target.criticalReduction, target.defense.immunity, target.defense.resistance].every(isNonnegativeInteger)
    && Object.values(target.defense).every(Number.isSafeInteger)
    && (!target.spent || Object.values(target.spent).every(isNonnegativeInteger));
}

export function resolveSweepingStrike({ rank, seed, dice, flatBonus, targets }: SweepingStrikeInput): SweepingStrikeDamage[]
{
  if (!SWEEPING_STRIKE_RANKS.includes(rank) || targets.length < SWEEPING_STRIKE_MIN_TARGETS || targets.length > sweepingStrikeTargetLimit(rank))
    throw new RangeError("Invalid target count for Sweeping Strike rank.");
  if (!isNonnegativeInteger(seed) || seed > SWEEPING_STRIKE_SEED_MAX || !Number.isSafeInteger(flatBonus) ||
    !targets.every(validTarget))
    throw new RangeError("Invalid roll or defense values for Sweeping Strike.");
  for (const die of dice)
  {
    if (!die || !isNonnegativeInteger(die.face) || die.face === 0 || !Number.isSafeInteger(die.bonus) || !Number.isSafeInteger(die.critical))
      throw new RangeError("Each Sweeping Strike die requires a positive face and integer bonuses.");
  }

  const eligible = dice.flatMap((die, position) => die.phantom ? [] : [position]);
  const maxImmunity = Math.max(...targets.map(target => target.defense.immunity));
  const order = sampleDice(eligible, maxImmunity, createRng(seed));
  return targets.map(target => resolveTarget(target, dice, flatBonus, order.slice(0, target.defense.immunity)));
}
