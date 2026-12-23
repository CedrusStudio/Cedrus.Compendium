import { describe, expect, it, vi } from "vitest";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime } from "../CombatState";
import { hasForcedTest } from "../opponentMemory";
import { expectedShieldAttackBonus, resolveShieldAttack, resolveShieldAttackKnockdown } from "../shieldAttack";
import { makeSnapshot } from "./engineFixtures";

const stat = (value: number, bonus = 0, testBonus = 0) => ({ grade: 1, value, bonus, testBonus });

function fighter(id: string, strength: number, dexterity = 0)
{
  return createRuntime(makeSnapshot(id, { characteristics: { strength: stat(strength), dexterity: stat(dexterity) } }));
}

describe("shield attack", () =>
{
  it.each([[1, -1, 0], [2, 0, 0.5], [3, 1, 1.75]])(
    "uses the rank %i modifier in resolution and deterministic scoring",
    (grade, modifier, meanBonus) =>
    {
      const attacker = fighter("attacker", 3);
      const defender = fighter("defender", 3);
      const log = new CombatLogBuilder(42);

      expect(expectedShieldAttackBonus(attacker, defender, grade)).toBe(meanBonus);
      expect(resolveShieldAttack(attacker, defender, grade, () => 0, log)).toEqual({ damage: modifier > 0 ? 2 : 0 });
      expect(log.build().events).toEqual([{
        kind: "contestedTest", sourceId: "attacker", targetId: "defender",
        attackerResult: 4 + modifier, defenderResult: 4, margin: modifier, win: modifier > 0,
        shieldAttack: { modifier, defense: "strength", damage: modifier > 0 ? 2 : 0 },
      }]);
    },
  );

  it.each([1, 7, 8, 11])("uses a winning margin of %i for the pending damage and balance ST", margin =>
  {
    const attacker = fighter("attacker", 3 + margin);
    const defender = fighter("defender", 3);
    const log = new CombatLogBuilder(42);
    const random = vi.fn(() => 0);

    expect(resolveShieldAttack(attacker, defender, 2, random, log)).toEqual({
      damage: margin + 1,
      ...(margin >= 8 && { knockdownSt: margin }),
    });
    expect(random).toHaveBeenCalledTimes(2);
    expect(log.build().events).toHaveLength(1);
    expect(defender.currentHp).toBe(defender.snapshot.maxHp);
  });

  it("uses active buffs and triggers Steel Resistance only when the defender chooses Strength and wins", () =>
  {
    const attacker = fighter("attacker", 5);
    const defender = fighter("defender", 4, 6);
    defender.snapshot.steelResistance = 2;
    const profile = createDefaultBuffProfile();
    profile.characteristics.strength = { grade: 0, value: 0, bonus: 2, testBonus: 1 };
    const log = new CombatLogBuilder(42);

    expect(resolveShieldAttack(attacker, defender, 2, () => 0, log)).toEqual({ damage: 0 });
    defender.activeBuffs.push({ profile, remaining: 1 });
    expect(resolveShieldAttack(attacker, defender, 2, () => 0, log)).toEqual({ damage: 0 });
    expect(resolveShieldAttack(fighter("stronger", 8), defender, 2, () => 0, log)).toEqual({ damage: 2 });

    const events = log.build().events;
    expect(events[0]).toMatchObject({ shieldAttack: { defense: "dexterity" }, defenderResult: 7 });
    expect(events[0]).not.toHaveProperty("opponentPerk");
    expect(events[1]).toMatchObject({
      shieldAttack: { defense: "strength" }, defenderResult: 8,
      opponentPerk: { perk: "steelResistance", rank: 2, initiatorId: "attacker", wearerId: "defender" },
    });
    expect(events[2]).not.toHaveProperty("opponentPerk");
    expect(defender.snapshot.skills.characteristics.strength).toEqual(stat(4));
  });

  it("halves a prone defender's effective Strength against a standing attacker while preserving the die", () =>
  {
    const attacker = fighter("attacker", 9);
    const defender = fighter("defender", 6, 6);
    defender.snapshot.skills.characteristics.strength = { grade: 3, value: 6, bonus: 1, testBonus: 2 };
    defender.prone = true;
    const log = new CombatLogBuilder(42);

    expect(resolveShieldAttack(attacker, defender, 2, () => 0.75, log)).toEqual({ damage: 3 });
    expect(log.build().events[0]).toMatchObject({
      attackerResult: 11, defenderResult: 9, shieldAttack: { defense: "strength" },
    });

    defender.snapshot.skills.characteristics.dexterity = stat(7);
    expect(resolveShieldAttack(attacker, defender, 2, () => 0.75, log)).toEqual({ damage: 3 });
    expect(log.build().events[1]).toMatchObject({ defenderResult: 9, shieldAttack: { defense: "dexterity" } });

    attacker.prone = true;
    expect(resolveShieldAttack(attacker, defender, 2, () => 0.75, log)).toEqual({ damage: 0 });
    expect(log.build().events[2]).toMatchObject({
      attackerResult: 11, defenderResult: 14, shieldAttack: { defense: "strength" },
    });
  });

  it("reports a possible forced Strength test only for an available shield attack", () =>
  {
    const attack: ManeuverDefinition = {
      ...toManeuverDefinition({
        id: "shield", name: "Atak Tarczą", description: "", grade: 2, price: 2, tags: [], castTime: "Standardowa",
      }),
      warrior: "shieldAttack",
    };
    const source = { ...fighter("attacker", 4).snapshot, usesShield: true, maneuvers: [attack] };
    expect(hasForcedTest(source, "strength")).toBe(true);
    expect(hasForcedTest(source, "fencing")).toBe(false);
    expect(hasForcedTest({ ...source, usesShield: false }, "strength")).toBe(false);
    expect(hasForcedTest({ ...source, usesShield: undefined }, "strength")).toBe(false);
    expect(hasForcedTest({ ...source, attackKind: "rangedPhysical" }, "strength")).toBe(false);
    expect(hasForcedTest({ ...source, offenses: [] }, "strength")).toBe(false);
    expect(hasForcedTest({ ...source, maneuvers: [{ ...attack, simulatable: false }] }, "strength")).toBe(false);
  });
});

describe("shield attack balance test", () =>
{
  it.each([[0, 6, true], [0.25, 7, true], [0.5, 8, true], [0.75, 9, false]])(
    "uses the saved talent die and bonus, with a tie failing",
    (face, result, failed) =>
    {
      const attacker = fighter("attacker", 10);
      const defender = fighter("defender", 0, 100);
      defender.snapshot.balance = { grade: 2, bonus: 5 };
      const log = new CombatLogBuilder(42);

      expect(resolveShieldAttackKnockdown(attacker, defender, 8, () => face, log)).toBe(failed);
      expect(log.build().events).toEqual([{
        kind: "saveTest", sourceId: "attacker", targetId: "defender", roll: result,
        st: 8, failMargin: Math.max(0, 8 - result), failed, shieldAttack: true,
      }]);
    },
  );

  it("uses the default talent die with no bonus when the defender has no balance talent", () =>
  {
    const log = new CombatLogBuilder(42);
    const random = vi.fn(() => 0.99);

    expect(resolveShieldAttackKnockdown(fighter("attacker", 12), fighter("defender", 0), 8, random, log)).toBe(true);
    expect(random).toHaveBeenCalledTimes(1);
    expect(log.build().events).toEqual([{
      kind: "saveTest", sourceId: "attacker", targetId: "defender", roll: 6,
      st: 8, failMargin: 2, failed: true, shieldAttack: true, balanceFallback: true,
    }]);
  });
});
