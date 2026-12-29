import { describe, expect, it, vi } from "vitest";
import type { Offense } from "@/domain/characters/combat/Offense";
import { followUpStrikeTrigger } from "@/domain/characters/combat/followUpStrike";
import type { RollModifierEffect } from "../../effects/Effect";
import { rollMeleeDamage, rollOffenseWithModifiers } from "../rollOffense";
import { expectedEchoGain, offenseDice, preciseStrike, rollWarriorBlow, selectEchoDie, summarizeWarriorBlow, zealBonus } from "../warriorDice";

const offense: Offense = {
  id: "sword",
  name: "Sword",
  leadingWeapon: { amount: 1, grade: 3, bonus: 2, isPhantom: false, critical: { power: 6, range: 0 } },
  damageBonus: { amount: 2, grade: 2, bonus: 5, isPhantom: true },
};

function sequence(...draws: number[])
{
  return vi.fn(() =>
  {
    const draw = draws.shift();
    if (draw === undefined) throw new Error("Unexpected draw");
    return draw;
  });
}

describe("warrior damage dice", () =>
{
  it("chooses Echo before drawing faces and considers the critical window when comparing dice", () =>
  {
    const other = { ...offense.damageBonus, grade: 4 };
    const pool = offenseDice({ ...offense, damageBonus: other }, []);
    expect(expectedEchoGain(3, offense.leadingWeapon)).toBeGreaterThan(expectedEchoGain(4));
    const echo = selectEchoDie(pool.dice);
    const random = sequence(0, 0.99, 0, 0);
    const result = rollWarriorBlow(pool.dice, echo, random);
    expect(result.echo).toEqual({ pool: "leadingWeapon", index: 0, grade: 3, faces: [1, 6], kept: 6 });
    expect(summarizeWarriorBlow(result.dice, pool.flatBonus)).toMatchObject({
      total: 21, criticalBonus: 6, leadingRolls: [[6, true]],
    });
    expect(random).toHaveBeenCalledTimes(4);
  });

  it("uses only one weapon result for the follow-up pair check", () =>
  {
    const pool = offenseDice({ ...offense, leadingWeapon: { ...offense.leadingWeapon, amount: 2 } }, []);
    const result = rollWarriorBlow(pool.dice, selectEchoDie(pool.dice), sequence(0, 0.25, 0.25, 0, 0));
    const { leadingRolls, secondaryRolls } = summarizeWarriorBlow(result.dice, pool.flatBonus);
    expect(leadingRolls).toEqual([[2, false], [2, false]]);
    expect(followUpStrikeTrigger(leadingRolls, secondaryRolls)).toBe("single");
  });

  it.each([
    { rank: 1, sources: ["damageBonus"] },
    { rank: 2, sources: ["leadingWeapon"] },
    { rank: 3, sources: ["leadingWeapon", "damageBonus"] },
    { rank: 4, sources: ["leadingWeapon", "damageBonus"] },
  ] as const)("selects only the dice allowed by Precise Strike $rank", ({ rank, sources }) =>
  {
    const pool = offenseDice(offense, []);
    const roll = rollWarriorBlow(pool.dice, undefined, sequence(0, 0, 0.99));
    const random = sequence(...sources.map(() => 0.99));
    const result = preciseStrike(roll.dice, rank, random);
    expect(result?.rerolls.map(die => die.pool)).toEqual(sources);
    expect(result?.rerolls.map(die => die.index)).toEqual(sources.map(() => 0));
    expect(summarizeWarriorBlow(roll.dice, pool.flatBonus).criticalBonus).toBe(rank === 1 ? 0 : 6);
    expect(random).toHaveBeenCalledTimes(sources.length);
  });

  it("can reroll two different phantom damage dice at rank IV", () =>
  {
    const pool = offenseDice(offense, []);
    const roll = rollWarriorBlow(pool.dice, undefined, sequence(0.99, 0, 0));
    const result = preciseStrike(roll.dice, 4, sequence(0.99, 0.99));
    expect(result?.rerolls.map(({ pool, index }) => [pool, index])).toEqual([["damageBonus", 0], ["damageBonus", 1]]);
    expect(summarizeWarriorBlow(roll.dice, pool.flatBonus).total).toBe(27);
  });

  it("reports the number of rolled dice without changing unmodified draws or damage", () =>
  {
    const random = sequence(0, 0.5, 0.99);
    expect(rollMeleeDamage(offense, 0, random, [])).toEqual({
      total: 15, critical: false, criticalBonus: 0, removedDice: 0, weaponDice: 1, rolledDice: 3,
    });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("counts actual selected dice for Zeal without a second Echo die or flat bonuses", () =>
  {
    const pool = offenseDice(offense, [{ amount: 0, grade: 0, bonus: 3 }]);
    const result = rollWarriorBlow(pool.dice, selectEchoDie(pool.dice), sequence(0, 0.25, 0, 0));
    expect(zealBonus(result.dice)).toEqual({ dice: 3, bonus: 3 });
  });
});

describe("warrior modifiers in a physical attack", () =>
{
  const sword: Offense = {
    ...offense,
    leadingWeapon: { ...offense.leadingWeapon, grade: 2, bonus: 0, critical: { power: 0, range: 0 } },
    damageBonus: { ...offense.damageBonus, amount: 0, bonus: 0 },
  };
  const pair: Offense = { ...sword, leadingWeapon: { ...sword.leadingWeapon, amount: 2 } };

  it.each([
    { modifier: "advantage", base: 3 },
    { modifier: "disadvantage", base: 1 },
  ] as const)("rolls extra damage once after $modifier and includes it in all three warrior modifiers", ({ modifier, base }) =>
  {
    const mods: RollModifierEffect[] = [{ type: "roll", modifier }, { type: "roll", modifier: "extraDie", grade: 3 }];
    const random = sequence(0, 0.5, 0, 0.3, 0.99);
    const result = rollOffenseWithModifiers(sword, random, mods, [], undefined, { echo: true, preciseStrike: 1, zeal: true });
    expect(result).toMatchObject({
      total: base + 6 + 2,
      weaponDice: 1,
      warriorDice: {
        echo: { pool: "extraDie", index: 0, grade: 3, faces: [1, 2], kept: 2 },
        preciseStrike: { rank: 1, rerolls: [{ pool: "extraDie", index: 0, grade: 3, before: 2, after: 6, kept: 6 }] },
        zeal: { dice: 2, bonus: 2 },
      },
    });
    expect(random).toHaveBeenCalledTimes(5);
  });

  it("uses Echo in each advantage candidate and reports the winning candidate's faces", () =>
  {
    const random = sequence(0, 0.99, 0.25, 0.5);
    const result = rollOffenseWithModifiers(sword, random, [{ type: "roll", modifier: "advantage" }], [], undefined,
      { echo: true, preciseStrike: 2, zeal: true });
    expect(result.total).toBe(5);
    expect(result.warriorDice).toEqual({
      echo: { pool: "leadingWeapon", index: 0, grade: 2, faces: [1, 4], kept: 4 },
      zeal: { dice: 1, bonus: 1 },
    });
    expect(random).toHaveBeenCalledTimes(4);
  });

  it("keeps a worse Precise Strike reroll and removes the critical damage of the first face", () =>
  {
    const wideCritical: Offense = {
      ...sword,
      leadingWeapon: { ...sword.leadingWeapon, critical: { power: 1, range: 2 } },
    };
    const random = sequence(0.25, 0);
    const result = rollMeleeDamage(wideCritical, 0, random, [], undefined, { preciseStrike: 2 });
    expect(result).toMatchObject({
      total: 1,
      critical: false,
      criticalBonus: 0,
      warriorDice: { preciseStrike: { rank: 2, rerolls: [{ before: 2, after: 1, kept: 1 }] } },
    });
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("uses final weapon faces to create the follow-up pair and spends Precise Strike only once", () =>
  {
    const random = sequence(0.5, 0.25, 0.5, 0);
    const result = rollMeleeDamage(pair, 0, random, [], 1, { preciseStrike: 2, zeal: true });
    expect(result).toMatchObject({
      total: 10,
      followUpStrike: { grade: 2, roll: 1 },
      warriorDice: {
        preciseStrike: { rank: 2, rerolls: [{ pool: "leadingWeapon", index: 1, before: 2, after: 3, kept: 3 }] },
        zeal: { dice: 3, bonus: 3 },
      },
    });
    expect(random).toHaveBeenCalledTimes(4);
  });

  it.each([false, true])("checks a cross-weapon pair after Precise Strike with legacy pairs set to %s", legacyFollowUpStrike =>
  {
    const armed = { ...sword, secondaryWeapon: { ...sword.leadingWeapon } };
    const random = legacyFollowUpStrike ? sequence(0.5, 0.25, 0.5) : sequence(0.5, 0.25, 0.5, 0);
    const result = rollMeleeDamage(armed, 0, random, [], 1, { preciseStrike: 2 }, false, undefined, legacyFollowUpStrike);

    expect(result.warriorDice?.preciseStrike?.rerolls).toMatchObject([{ pool: "secondaryWeapon", before: 2, kept: 3 }]);
    if (legacyFollowUpStrike)
    {
      expect(result).toMatchObject({ total: 6, followUpStrikePending: true });
      expect(result).not.toHaveProperty("followUpStrike");
    }
    else
    {
      expect(result).toMatchObject({ total: 7, followUpStrike: { grade: 2, roll: 1 } });
      expect(result).not.toHaveProperty("followUpStrikePending");
    }
  });

  it("does not grant a follow-up when the reroll breaks the initial weapon pair", () =>
  {
    const random = sequence(0.25, 0.25, 0.5);
    const result = rollMeleeDamage(pair, 0, random, [], 1, { preciseStrike: 2 });
    expect(result.total).toBe(5);
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(3);
  });

  it.each([1, 2, 3, 4] as const)("allows unused Precise Strike rank %i to reroll the follow-up damage die", rank =>
  {
    const random = sequence(0.99, 0.99, 0, 0.99);
    const result = rollMeleeDamage(pair, 0, random, [], 1, { preciseStrike: rank });
    expect(result).toMatchObject({
      total: 12,
      followUpStrike: { grade: 2, roll: 4 },
      warriorDice: { preciseStrike: { rank, rerolls: [{ pool: "followUpStrike", index: 0, before: 1, after: 4, kept: 4 }] } },
    });
    expect(random).toHaveBeenCalledTimes(4);
  });

  it("asks the Precise Strike chooser after drawing the damage dice", () =>
  {
    const random = sequence(0.99, 0, 0.99, 0.99);
    const choose = vi.fn(() =>
    {
      expect(random).toHaveBeenCalledTimes(3);
      return 1 as const;
    });
    const result = rollMeleeDamage(offense, 0, random, [], undefined, { preciseStrike: choose });
    expect(choose).toHaveBeenCalledExactlyOnceWith(true);
    expect(result.warriorDice?.preciseStrike?.rerolls[0]).toMatchObject({ pool: "damageBonus", before: 1, kept: 4 });
  });

  it("skips the Precise Strike chooser when every face is too high", () =>
  {
    const random = sequence(0.99, 0.99, 0.99);
    const choose = vi.fn(() => 4 as const);
    const result = rollMeleeDamage(offense, 0, random, [], undefined, { preciseStrike: choose });
    expect(choose).not.toHaveBeenCalled();
    expect(result.warriorDice).toBeUndefined();
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("reports a weapon-only option and can offer newly granted follow-up damage", () =>
  {
    const random = sequence(0.25, 0.25, 0, 0.99);
    const choose = vi.fn((damageEligible: boolean) => damageEligible ? 1 as const : undefined);
    const result = rollMeleeDamage(pair, 0, random, [], 1, { preciseStrike: choose });
    expect(choose.mock.calls).toEqual([[false], [true]]);
    expect(result.warriorDice?.preciseStrike).toEqual({
      rank: 1, rerolls: [{ pool: "followUpStrike", index: 0, grade: 2, before: 1, after: 4, kept: 4 }],
    });
    expect(random).toHaveBeenCalledTimes(4);
  });

  it("counts dice from both weapons and phantom and added damage pools after immunity", () =>
  {
    const armed: Offense = {
      ...sword,
      secondaryWeapon: { ...sword.leadingWeapon, isPhantom: true },
      damageBonus: { ...offense.damageBonus, amount: 1 },
      additionalDamageBonus: { ...offense.damageBonus, amount: 1, bonus: 0 },
    };
    const mods: RollModifierEffect[] = [
      { type: "roll", modifier: "meleeDamage", grade: 1, bonus: 2 },
      { type: "roll", modifier: "meleeDamage", grade: 2 },
    ];
    const random = sequence(0, 0, 0, 0, 0);
    const result = rollMeleeDamage(armed, 1, random, mods, undefined, { zeal: true });
    expect(result).toMatchObject({ total: 17, weaponDice: 2, removedDice: 1, warriorDice: { zeal: { dice: 5, bonus: 5 } } });
    expect(random).toHaveBeenCalledTimes(5);
  });
});
