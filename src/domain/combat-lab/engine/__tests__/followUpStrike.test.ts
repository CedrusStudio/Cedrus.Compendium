import { describe, expect, it, vi } from "vitest";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { resolveAttack } from "@/domain/combat-lab/engine/resolveAttack";
import { resolveRangedAttack } from "@/domain/combat-lab/engine/resolveRangedAttack";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { describeEvent } from "@/domain/combat-lab/replay/describeEvent";

const defender = makeSnapshot("target", { defense: makeDefense("no-armor") });

describe("Cios za ciosem", () =>
{
  it.each([[1, 2], [2, 3], [3, 4]])("rolls the rank %i damage die and applies defense once", (rank, grade) =>
  {
    const attacker = { ...makeSnapshot("fighter", { offense: makeOffense("sword", 2, 4) }), followUpStrike: rank };
    const armoredTarget = makeSnapshot("target", { defense: makeDefense("armor", { resistance: 3 }) });
    const random = vi.fn(() => 0).mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0.99);
    const result = resolveAttack(attacker, armoredTarget, random);

    expect(result).toMatchObject({
      followUpStrike: { grade, roll: grade * 2 },
      raw: 2 + grade * 2,
      reduced: 3,
      dealt: 2 + grade * 2 - 3,
      critical: false,
    });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it.each([
    { title: "a triple", leading: [0, 0, 0], secondary: [] },
    { title: "two pairs", leading: [0, 0, 0.25, 0.25], secondary: [] },
    { title: "a pair spanning two weapons", leading: [0], secondary: [0] },
  ])("calls for manual adjudication with $title", ({ leading, secondary }) =>
  {
    const offense = makeOffense("sword", leading.length, 4);
    if (secondary.length) offense.secondaryWeapon = { ...offense.leadingWeapon, amount: secondary.length };
    const attacker = { ...makeSnapshot("fighter", { offense }), followUpStrike: 2 };
    const draws = [...leading, ...secondary];
    const random = vi.fn(() => draws.shift()!);
    const result = resolveAttack(attacker, defender, random);

    expect(result.followUpStrikePending).toBe(true);
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(leading.length + secondary.length);
  });

  it.each(["advantage", "disadvantage"] as const)("checks only the chosen weapon roll with %s", modifier =>
  {
    const attacker = { ...makeSnapshot("fighter", { offense: makeOffense("sword", 2, 4) }), followUpStrike: 1 };
    const draws = [0, 0, 0.375, 0.125, 0.99]; // 1 + 1 and 4 + 2, then the perk die
    const random = vi.fn(() => draws.shift()!);
    const result = resolveAttack(attacker, defender, random, { rollMods: [{ type: "roll", modifier }] });

    expect(result.raw).toBe(6);
    if (modifier === "advantage")
    {
      expect(result).not.toHaveProperty("followUpStrike");
      expect(random).toHaveBeenCalledTimes(4);
    }
    else
    {
      expect(result.followUpStrike).toEqual({ grade: 2, roll: 4 });
      expect(random).toHaveBeenCalledTimes(5);
    }
  });

  it.each([2, 3])("replays the result of %i matching weapon dice in a seeded duel", amount =>
  {
    const attacker = {
      ...makeSnapshot("fighter", { offense: makeOffense("sword", amount, 1), initiativeValue: 20 }),
      followUpStrike: 1,
    };
    const combat = runCombat(attacker, defender, { seed: 0, maxRounds: 1 });
    const attack = combat.events.find(event => event.kind === "attack" && event.actorId === attacker.id);

    expect(attack?.kind).toBe("attack");
    if (attack?.kind !== "attack") throw new Error("Missing attack in replay.");
    if (amount === 2)
    {
      expect(attack.followUpStrike).toMatchObject({ grade: 2, roll: expect.any(Number) });
      expect(attack.raw).toBe(2 + (attack.followUpStrike?.roll ?? 0));
      expect(describeEvent(attack, id => id)).toContain("Cios za ciosem k4");
    }
    else
    {
      expect(attack.followUpStrikePending).toBe(true);
      expect(attack.raw).toBe(3);
      expect(describeEvent(attack, id => id)).toContain("układ kości wymaga ręcznego rozliczenia");
    }
  });

  it("preserves the roll and random draw count without the perk", () =>
  {
    const attacker = makeSnapshot("fighter", { offense: makeOffense("sword", 2, 4) });
    const random = vi.fn(() => 0);
    const result = resolveAttack(attacker, defender, random);

    expect(result.raw).toBe(2);
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("ignores matching damage faces and flat damage modifiers", () =>
  {
    const offense = {
      ...makeOffense("sword", 1, 4, 2),
      damageBonus: { amount: 2, grade: 4, bonus: 2, isPhantom: false },
    };
    const attacker = { ...makeSnapshot("fighter", { offense }), followUpStrike: 2 };
    const random = vi.fn(() => 0);
    const result = resolveAttack(attacker, defender, random);

    expect(result.raw).toBe(7);
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(3);
  });

  it.each(["immunity", "stagger"] as const)("checks only the weapon dice left after %s", reduction =>
  {
    const attacker = { ...makeSnapshot("fighter", { offense: makeOffense("sword", 2, 4) }), followUpStrike: 2 };
    const armoredTarget = makeSnapshot("target", { defense: makeDefense("armor", { immunity: 1 }) });
    const random = vi.fn(() => 0);
    const result = resolveAttack(attacker, reduction === "immunity" ? armoredTarget : defender, random, {
      attackerStaggered: reduction === "stagger",
    });

    expect(result.raw).toBe(1);
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(1);
  });

  it.each(["rangedPhysical", "rangedMagic"] as const)("ignores matching weapon faces with %s", attackKind =>
  {
    const attacker = {
      ...makeSnapshot("shooter", { offense: makeOffense("shot", 2, 4), precisionValue: 30, attackKind }),
      followUpStrike: 3,
    };
    const random = vi.fn(() => 0);
    const result = resolveRangedAttack(attacker, defender, random, { distanceST: 1, category: "bezpośrednie" });

    expect(result).toMatchObject({ hit: true, raw: 2 });
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(3);
  });
});
