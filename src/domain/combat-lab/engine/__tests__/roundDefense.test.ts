import { describe, expect, it } from "vitest";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { createRoundDefense, reduceDamage } from "@/domain/combat-lab/engine/damage";
import { resolveAttack } from "@/domain/combat-lab/engine/resolveAttack";
import { resolveRangedAttack } from "@/domain/combat-lab/engine/resolveRangedAttack";

describe("round defense", () =>
{
  it("spends only eligible layers and shares those layers across damage types", () =>
  {
    const defense = makeDefense("defense", { parry: 2, dodge: 1, block: 2, protection: 2, bonus: 1, resistance: 1 });
    const spent = createRoundDefense();

    expect(reduceDamage(2, defense, "bezpośrednie", spent)).toBe(0);
    expect(spent).toEqual({ sources: 1, parry: 0, dodge: 0, block: 0, armor: 1, unique: 0 });
    expect(reduceDamage(5, defense, "zwyczajne", spent)).toBe(0);
    expect(spent).toEqual({ sources: 2, parry: 2, dodge: 1, block: 1, armor: 1, unique: 0 });
    expect(reduceDamage(4, defense, "blokowane", spent)).toBe(0);
    expect(spent).toEqual({ sources: 3, parry: 2, dodge: 1, block: 2, armor: 2, unique: 1 });
    expect(reduceDamage(4, defense, "bezpośrednie", spent)).toBe(3);
  });

  it("applies resistance to the first six positive eligible sources and leaves reduction until needed", () =>
  {
    const defense = makeDefense("defense", { protection: 4, resistance: 5 });
    const spent = createRoundDefense();

    expect(reduceDamage(4, defense, "nieuchronne", spent)).toBe(4);
    expect(reduceDamage(4, defense, "śmiertelne", spent)).toBe(4);
    expect(reduceDamage(0, defense, "zwyczajne", spent)).toBe(0);
    expect(reduceDamage(-1, defense, "zwyczajne", spent)).toBe(0);
    expect(spent).toEqual(createRoundDefense());

    for (let source = 0; source < 6; source++)
    {
      expect(reduceDamage(1, defense, "zwyczajne", spent)).toBe(0);
    }
    expect(spent).toEqual({ ...createRoundDefense(), sources: 6 });
    expect(reduceDamage(8, defense, "zwyczajne", spent)).toBe(4);
    expect(reduceDamage(8, defense, "zwyczajne", spent)).toBe(8);
    expect(reduceDamage(8, defense, "zwyczajne", createRoundDefense())).toBe(0);
  });

  it("carries spending through changes in capacity and keeps armor and unique reduction independent", () =>
  {
    const defense = makeDefense("defense", { parry: 2, protection: 3, bonus: 3 });
    const spent = createRoundDefense();

    expect(reduceDamage(4, defense, "zwyczajne", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 2, armor: 2, unique: 0 });
    expect(reduceDamage(2, { ...defense, protection: 0 }, "bezpośrednie", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 2, armor: 2, unique: 2 });
    expect(reduceDamage(4, { ...defense, protection: 4, parry: 5 }, "zwyczajne", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 5, armor: 3, unique: 2 });
  });

  it("keeps unspent dodge when a hook lowers previously spent parry", () =>
  {
    const defense = makeDefense("guard", { parry: 2, dodge: 2 });
    const spent = createRoundDefense();
    expect(reduceDamage(2, defense, "zwyczajne", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 2, dodge: 0 });
    expect(reduceDamage(3, { ...defense, parry: 0 }, "zwyczajne", spent)).toBe(1);
    expect(spent).toMatchObject({ parry: 2, dodge: 2 });
  });

  it("applies signed penalties to the eligible pool without negative spending", () =>
  {
    const defense = makeDefense("defense", { block: -2, parry: 5, protection: 1 });
    const spent = createRoundDefense();

    expect(reduceDamage(6, defense, "zwyczajne", spent)).toBe(2);
    expect(spent).toMatchObject({ parry: 4, block: 0, armor: 0 });
    expect(reduceDamage(3, defense, "zwyczajne", spent)).toBe(3);
    expect(reduceDamage(1, defense, "bezpośrednie", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 4, block: 0, armor: 1 });
  });

  it("resolves raw damage when no defense is available", () =>
  {
    const spent = createRoundDefense();

    expect(reduceDamage(7, undefined, "zwyczajne", spent)).toBe(7);
    expect(spent).toEqual({ ...createRoundDefense(), sources: 1 });
    expect(reduceDamage(7, undefined, "zwyczajne")).toBe(7);
  });

  it("shares the ledger between ranged and melee hits and shows actual melee defense", () =>
  {
    const offense = makeOffense("weapon", 1, 3);
    offense.damageBonus.bonus = 5;
    const attacker = makeSnapshot("attacker", { offense, precisionValue: 20 });
    const defender = makeSnapshot("defender", {
      defense: makeDefense("defense", { immunity: 1, resistance: 2, parry: 1, protection: 3 }),
    });
    const defenseSpent = createRoundDefense();
    const random = () => 0.9;
    const options = { category: "bezpośrednie" as const, defenseSpent };

    expect(resolveRangedAttack(attacker, defender, random, { ...options, distanceST: 100 })).toMatchObject({ hit: false });
    expect(defenseSpent.sources).toBe(0);
    expect(resolveRangedAttack(attacker, defender, random, { ...options, distanceST: 1 })).toMatchObject({ raw: 5, dealt: 0 });
    expect(resolveAttack(attacker, defender, random, { defenseSpent })).toMatchObject({
      raw: 5,
      dealt: 2,
      breakdown: { resistance: 2, reduction: 1, immunityDice: 1 },
    });
    expect(resolveAttack(attacker, defender, random, { defenseSpent })).toMatchObject({
      raw: 5,
      dealt: 3,
      breakdown: { resistance: 2, reduction: 0, immunityDice: 1 },
    });
    expect(defenseSpent.sources).toBe(3);
  });
});
