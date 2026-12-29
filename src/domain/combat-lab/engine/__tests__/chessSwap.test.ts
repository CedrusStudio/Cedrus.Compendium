import { describe, expect, it } from "vitest";
import { prepareChessSwap } from "../chessSwap";
import { resolveAttack } from "../resolveAttack";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const offense = {
  ...makeOffense("swords", 1, 3),
  secondaryWeapon: makeOffense("sword", 1, 4).leadingWeapon,
};
const fighter = makeSnapshot("fighter", { offense });
const defender = makeSnapshot("defender");

describe("Szachowa Podmiana I", () =>
{
  it("omits a conversion when no weapon dice remain", () =>
  {
    const empty = makeSnapshot("empty", { offense: makeOffense("none", 0, 0) });
    expect(resolveAttack(empty, defender, () => 0.5, { chessSwap: true })).not.toHaveProperty("chessSwap");
  });

  it("halves weapon ranks, independently of weapon traits and existing damage", () =>
  {
    const equipped = {
      ...offense,
      leadingWeapon: { ...offense.leadingWeapon, bonus: 3, critical: { power: 5, range: 1 }, isPhantom: true },
      secondaryWeapon: { ...offense.secondaryWeapon, bonus: 2 },
      damageBonus: { amount: 1, grade: 5, bonus: 9, isPhantom: false },
      additionalDamageBonus: { amount: 1, grade: 3, bonus: -2, isPhantom: true },
    };
    const swapped = prepareChessSwap(equipped);
    expect(swapped.offense.leadingWeapon).toEqual({ ...equipped.leadingWeapon, grade: 1 });
    expect(swapped.offense.secondaryWeapon).toEqual({ ...equipped.secondaryWeapon, grade: 2 });
    expect(swapped.offense.damageBonus).toBe(equipped.damageBonus);
    expect(swapped.offense.additionalDamageBonus).toBe(equipped.additionalDamageBonus);
    expect(swapped.additions).toEqual([
      { amount: 1, grade: 1, bonus: 0, isPhantom: true },
      { amount: 1, grade: 2, bonus: 0, isPhantom: true },
    ]);
    const result = resolveAttack(makeSnapshot("fighter", { offense: equipped }), defender, () => 0.99, { chessSwap: true });
    expect(result.raw).toBe(45);
    expect(result.critical).toBe(true);
    expect(result.chessSwap).toEqual({
      pools: [
        { pool: "leadingWeapon", amount: 1, fromGrade: 3, grade: 1 },
        { pool: "secondaryWeapon", amount: 1, fromGrade: 4, grade: 2 },
      ],
      phantomRolls: [2, 4],
      phantomTotal: 6,
    });
  });

  it("applies the rank floor and includes an added prone weapon die", () =>
  {
    const armed = makeSnapshot("fighter", { offense: makeOffense("sword", 1, 1) });
    const result = resolveAttack(armed, defender, () => 0.99, { chessSwap: true, defenderProne: true });
    expect(result.raw).toBe(8);
    expect(result.chessSwap?.pools).toEqual([{ pool: "leadingWeapon", amount: 2, fromGrade: 1, grade: 1 }]);
    expect(result.chessSwap?.phantomRolls).toEqual([2, 2]);
  });

  it("applies stagger first and keeps the remaining phantom damage through immunity", () =>
  {
    const protectedDefender = makeSnapshot("defender", { defense: makeDefense("defense", { immunity: 3 }) });
    const result = resolveAttack(fighter, protectedDefender, () => 0.99, {
      chessSwap: true,
      attackerStaggered: true,
      rollMods: [{ type: "roll", modifier: "extraDie", grade: 3 }],
    });
    expect(result.raw).toBe(4);
    expect(result.breakdown.immunityDice).toBe(2);
    expect(result.chessSwap?.pools).toEqual([{ pool: "secondaryWeapon", amount: 1, fromGrade: 4, grade: 2 }]);
    expect(result.chessSwap?.phantomRolls).toEqual([4]);
  });

  it("uses the shortened weapon ranks when selecting a die to remove for immunity", () =>
  {
    const equipped = {
      ...offense,
      damageBonus: { amount: 1, grade: 2, bonus: 0, isPhantom: false },
    };
    const protectedDefender = makeSnapshot("defender", { defense: makeDefense("defense", { immunity: 1 }) });
    const result = resolveAttack(makeSnapshot("fighter", { offense: equipped }), protectedDefender, () => 0.99, {
      chessSwap: true,
    });
    // The shortened d2 weapon die is now the cheapest, leaving the d4 bonus.
    expect(result.raw).toBe(14);
    expect(result.breakdown.immunityDice).toBe(1);
    expect(result.chessSwap?.phantomRolls).toEqual([2, 4]);
  });

  it.each(["advantage", "disadvantage"] as const)("retains the selected phantom faces with %s", modifier =>
  {
    const draws = [0, 0, 0, 0, 0, 0, 0.99, 0.99];
    const result = resolveAttack(fighter, defender, () => draws.shift()!, {
      chessSwap: true, rollMods: [{ type: "roll", modifier }],
    });
    expect(result.raw).toBe(modifier === "advantage" ? 8 : 4);
    expect(result.chessSwap?.phantomRolls).toEqual(modifier === "advantage" ? [2, 4] : [1, 1]);
    expect(draws).toHaveLength(0);
  });

  it("includes the phantom dice in warrior damage perks and reports the final faces", () =>
  {
    const draws = [0.99, 0.99, 0.99, 0, 0.99];
    const result = resolveAttack(fighter, defender, () => draws.shift()!, {
      chessSwap: true, warriorDice: { preciseStrike: 1, zeal: true },
    });
    expect(result.chessSwap?.phantomRolls).toEqual([2, 4]);
    expect(result.warriorDice?.preciseStrike?.rerolls[0]).toMatchObject({ pool: "chessSwapDamage", before: 1, after: 4 });
    expect(result.warriorDice?.zeal?.dice).toBe(4);
    expect(result.raw).toBe(16);
    expect(draws).toHaveLength(0);
  });

  it("preserves old damage rolls and draw counts without the maneuver", () =>
  {
    const draws = [0.99, 0.99, 0.99];
    const result = resolveAttack(fighter, defender, () => draws.shift()!, {
      legacyW16: true,
      legacyFollowUpStrike: true,
      rollMods: [{ type: "roll", modifier: "extraDie", grade: 1 }],
    });
    expect(result.raw).toBe(16);
    expect(result).not.toHaveProperty("chessSwap");
    expect(draws).toHaveLength(0);
  });

  it("requires an armed melee profile", () =>
  {
    const unarmed = { ...fighter, unarmedOffenseId: offense.id };
    expect(resolveAttack(unarmed, defender, () => 0, { chessSwap: true }).chessSwap).toBeUndefined();
    const ranged = makeSnapshot("archer", { offense, attackKind: "rangedPhysical" });
    expect(resolveAttack(ranged, defender, () => 0, { chessSwap: true }).chessSwap).toBeUndefined();
  });
});
