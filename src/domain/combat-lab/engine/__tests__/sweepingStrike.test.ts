import { describe, expect, it } from "vitest";
import { createRoundDefense } from "@/domain/characters/combat/DefenseResolution";
import {
  resolveSweepingStrike,
  SweepingStrikeOverflowError,
  type SweepingStrikeDie,
  type SweepingStrikeInput,
  type SweepingStrikeTarget,
} from "../sweepingStrike";

function target(overrides: Partial<SweepingStrikeTarget> = {}): SweepingStrikeTarget
{
  return {
    defense: { immunity: 0, resistance: 0, parry: 0, dodge: 0, block: 0, protection: 0, bonus: 0 },
    criticalReduction: 0,
    barrier: 0,
    hp: 12,
    ...overrides,
  };
}

function input(overrides: Partial<SweepingStrikeInput> = {}): SweepingStrikeInput
{
  return { rank: 1, seed: 1, flatBonus: 3, dice: [], targets: [target(), target()], ...overrides };
}

describe("Zamaszysty Cios", () =>
{
  it("uses one seeded removal order without replacement and drops only whole ordinary dice", () =>
  {
    const spent = Object.freeze({ sources: 2, parry: 3, dodge: 1, block: 3, armor: 2, unique: 1 });
    const main = target({
      defense: { immunity: 1, resistance: 4, parry: 5, dodge: 2, block: 3, protection: 4, bonus: 1 },
      criticalReduction: 6,
      spent,
      barrier: 5,
      hp: 6,
    });
    const extra = target({
      defense: { ...target().defense, immunity: 10, resistance: 100 },
      criticalReduction: 9,
      spent: { ...createRoundDefense(), sources: 6 },
      barrier: 40,
    });
    const swing = input({
      dice: Object.freeze([
        { face: 6, bonus: 2, critical: 7, phantom: false },
        { face: 3, bonus: 5, critical: 4, phantom: true },
        { face: 2, bonus: 4, critical: 3, phantom: false },
      ]),
      flatBonus: 5,
      targets: [main, extra, main],
      rank: 2,
    });
    const result = resolveSweepingStrike(swing);
    expect(result).toEqual([
      {
        removedDice: [2], keptBonus: 7, keptCritical: 11, criticalReduction: 6, rawDamage: 32, damage: 26,
        resistance: 4, reduction: 5, barrierLoss: 5, barrierRemaining: 0, hpLoss: 6, hpRemaining: 0,
      },
      {
        removedDice: [2, 0], keptBonus: 5, keptCritical: 4, criticalReduction: 4, rawDamage: 17, damage: 13,
        resistance: 0, reduction: 0, barrierLoss: 13, barrierRemaining: 27, hpLoss: 0, hpRemaining: 12,
      },
      result[0],
    ]);
    expect(resolveSweepingStrike(swing)).toEqual(result);
    expect(resolveSweepingStrike({ ...swing, seed: 0 })[0]?.removedDice).toEqual([0]);
  });

  it("reports actual defense spent and halves only the damage after the barrier, rounded down", () =>
  {
    const main = target({ defense: { ...target().defense, resistance: 7, parry: 6 } });
    const extra = target({ hp: 0 });
    expect(resolveSweepingStrike(input({ targets: [main, extra] }))).toMatchObject([
      { resistance: 3, reduction: 0, hpLoss: 0, hpRemaining: 12 },
      { resistance: 0, reduction: 0, hpLoss: 1, hpRemaining: -1 },
    ]);
  });

  it.each([[1, 2], [2, 3], [3, 4]] as const)("limits rank %s to 2–%s targets", (rank, maximum) =>
  {
    const targets = Array.from({ length: maximum + 1 }, () => target());
    expect(() => resolveSweepingStrike(input({ rank, targets: targets.slice(0, 1) }))).toThrow(RangeError);
    expect(resolveSweepingStrike(input({ rank, targets: targets.slice(0, 2) }))).toHaveLength(2);
    expect(resolveSweepingStrike(input({ rank, targets: targets.slice(0, maximum) }))).toHaveLength(maximum);
    expect(() => resolveSweepingStrike(input({ rank, targets }))).toThrow(RangeError);
  });

  it("rejects invalid faces, missing dice, seeds and defense values", () =>
  {
    expect(() => resolveSweepingStrike(input({ dice: [{ face: NaN, bonus: 0, critical: 0, phantom: false }] }))).toThrow(RangeError);
    expect(() => resolveSweepingStrike(input({ dice: new Array<SweepingStrikeDie>(1) }))).toThrow(RangeError);
    expect(() => resolveSweepingStrike(input({ dice: [{ face: 0, bonus: 0, critical: 0, phantom: false }] }))).toThrow(RangeError);
    expect(() => resolveSweepingStrike(input({ seed: -1 }))).toThrow(RangeError);
    expect(() => resolveSweepingStrike(input({ targets: [target({ barrier: -1 }), target()] }))).toThrow(RangeError);
  });

  it("rejects overflows in accumulated rolls, active defense and remaining HP", () =>
  {
    const dice = [{ face: 1, bonus: 1, critical: 0, phantom: false }];
    const max = Number.MAX_SAFE_INTEGER;
    expect(() => resolveSweepingStrike(input({ dice, flatBonus: max }))).toThrow(SweepingStrikeOverflowError);
    expect(resolveSweepingStrike(input({ dice, flatBonus: max - 2 }))[0]?.rawDamage).toBe(max);

    const overflowDefense = target({ defense: { ...target().defense, parry: max, dodge: 1 } });
    expect(() => resolveSweepingStrike(input({ targets: [overflowDefense, target()] }))).toThrow(SweepingStrikeOverflowError);
    const overflowHealth = target({ hp: Number.MIN_SAFE_INTEGER });
    expect(() => resolveSweepingStrike(input({ targets: [overflowHealth, target()] }))).toThrow(SweepingStrikeOverflowError);
  });
});
