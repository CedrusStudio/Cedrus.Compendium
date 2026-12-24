import { describe, expect, it } from "vitest";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { makeDefense, makeOffense, makeSnapshot } from "../../engine/__tests__/engineFixtures";
import { selectDefaultDefense, selectDefaultOffense } from "../../engine/CombatantSnapshot";
import { createRoundDefense } from "../../engine/damage";
import { resolveAttack } from "../../engine/resolveAttack";
import { resolveRangedAttack } from "../../engine/resolveRangedAttack";
import { comparisonManeuvers, canCompareManeuverPair, buildVariants } from "./variants";

function strike(id: string, price: number): ManeuverDefinition
{
  return {
    id, name: id, grade: 1, price, description: "", tags: [],
    castTime: "Standardowa", cooldown: 2, cost: { castTime: "Standardowa" }, hardRequirements: [],
    effects: [{ type: "roll", modifier: "meleeDamage", bonus: 3 }],
  };
}

describe("designer snapshot variants", () =>
{
  it("uses the replacement build and keeps the focal slot ID in both arms", () =>
  {
    const original = makeSnapshot("A");
    const replacement = makeSnapshot("C", { maxHp: 28 });
    const [before, after] = buildVariants(original, { kind: "archetype", replacement });
    expect(before).toEqual(original);
    expect(after).toEqual({ ...replacement, id: "A", sourceCharacterId: "C" });

    before.skills.attributes.fencing.value = 6;
    after.offenses[0]!.leadingWeapon.amount = 7;
    expect(original.skills.attributes.fencing.value).toBe(0);
    expect(replacement.offenses[0]!.leadingWeapon.amount).toBe(2);
  });

  it.each([0, 20])("adds exactly two physical points with immunity %i", immunity =>
  {
    const twoWeapons = makeOffense("two-weapons", 2, 4, 2);
    twoWeapons.secondaryWeapon = { ...twoWeapons.leadingWeapon, amount: 3 };
    twoWeapons.damageBonus = { amount: 2, grade: 3, bonus: 3, isPhantom: false };
    twoWeapons.additionalDamageBonus = { amount: 1, grade: 2, bonus: 1, isPhantom: false };
    const source = makeSnapshot("A", { offense: twoWeapons });
    source.offenses.unshift(makeOffense("unselected", 1, 2));
    const opponent = makeSnapshot("B", { defense: makeDefense("defense", { immunity }) });
    const [before, after] = buildVariants(source, { kind: "damage", delta: 2 });

    const first = resolveAttack(before, opponent, () => 0.5);
    const second = resolveAttack(after, opponent, () => 0.5);
    expect(second.raw - first.raw).toBe(2);
    expect(second.breakdown.immunityDice).toBe(Math.min(8, immunity));
    expect(before).toEqual(source);
    expect(after.offenses[0]).toEqual(source.offenses[0]);
    expect(selectDefaultOffense(after)).toEqual({
      ...twoWeapons,
      damageBonus: { ...twoWeapons.damageBonus, bonus: 5 },
    });
  });

  it("adds the flat points to a successful physical shot without changing spell offense", () =>
  {
    const archer = makeSnapshot("A", { attackKind: "rangedPhysical", precisionValue: 20 });
    archer.spells = [{
      id: "spell", name: "spell", offense: makeOffense("spell-profile", 2, 3),
      castTime: "Standardowa", costEssence: 0,
    }];
    const [before, after] = buildVariants(archer, { kind: "damage", delta: 2 });
    const opponent = makeSnapshot("B");
    const options = { category: "bezpośrednie", distanceST: 5 } as const;
    const first = resolveRangedAttack(before, opponent, () => 0.5, options);
    const second = resolveRangedAttack(after, opponent, () => 0.5, options);
    expect(second).toMatchObject({ hit: true, attackRoll: first.attackRoll, raw: first.raw + 2 });
    expect(after.spells).toEqual(archer.spells);
    expect(after.spells[0]!.offense).not.toBe(archer.spells[0]!.offense);
  });

  it("adds protection once to the selected armor ledger for the entire round", () =>
  {
    const opponent = makeSnapshot("B");
    const defender = makeSnapshot("A", {
      defense: makeDefense("default", { protection: 4, parry: 1, resistance: 2 }),
    });
    defender.defenses.unshift(makeDefense("unselected", { protection: 25 }));
    const [before, after] = buildVariants(defender, { kind: "protection", delta: 2 });

    expect(after.defenses[0]).toEqual(before.defenses[0]);
    expect(selectDefaultDefense(after)).toEqual({ ...selectDefaultDefense(before), protection: 6 });
    const attackTwice = (target: typeof defender) =>
    {
      const ledger = createRoundDefense();
      const hit = () => resolveAttack(opponent, target, () => 0.5, { defenseSpent: ledger }).dealt;
      return [hit(), hit(), ledger.armor];
    };
    const [originalFirst, originalSecond, originalArmor] = attackTwice(before);
    expect(attackTwice(after)).toEqual([originalFirst! - 2, originalSecond, originalArmor! + 2]);
    expect(defender.defenses[1]!.protection).toBe(4);
  });

  it("rejects unavailable stat adjustments", () =>
  {
    const mage = makeSnapshot("A", { attackKind: "rangedMagic" });
    expect(() => buildVariants(mage, { kind: "damage", delta: 2 })).toThrow("fizycznego profilu ataku");
    const fighter = makeSnapshot("A");
    expect(() => buildVariants(fighter, { kind: "protection", delta: -1 })).toThrow("poniżej zera");
    expect(() => buildVariants(fighter, { kind: "damage", delta: 2.5 })).toThrow("liczbą całkowitą");
    fighter.defenses = [];
    expect(() => buildVariants(fighter, { kind: "protection", delta: 2 })).toThrow("profilu obrony");
  });

  it("keeps context-dependent moves eligible and removes fixed incompatibilities", () =>
  {
    const original = makeSnapshot("A", { maneuvers: [
      strike("standard", 2),
      { ...strike("revenge", 2), warrior: "revenge", effects: [] },
      { ...strike("shield", 2), warrior: "shieldAttack", effects: [] },
      { ...strike("unsupported", 2), simulatable: false },
      { ...strike("unmapped", 2), effects: [] },
      { ...strike("essence", 2), cost: { castTime: "Standardowa", essence: 1 } },
      { ...strike("missing-profile", 2), effects: [{ type: "buff", profile: { profileId: "missing" }, duration: 1 }] },
      { ...strike("hard-requirement", 2), hardRequirements: [{ kind: "shield" }] },
      strike("duplicate", 2),
      strike("duplicate", 2),
      { ...strike("no-provider", 2), effects: [{ type: "custom", effectType: "missing", data: {} }] },
      { ...strike("push", 2), effects: [{ type: "push", distance: 1 }] },
      { ...strike("a", 2), name: "same" },
      { ...strike("b", 2), name: "same" },
    ] });
    expect(comparisonManeuvers(original).map(m => m.id)).toEqual(["standard", "revenge"]);
    expect(comparisonManeuvers({ ...original, attackKind: "rangedPhysical" }).map(m => m.id)).toEqual(["revenge"]);
  });

  it("requires a fresh Aegis variant to keep an essence source and preserves the archived pairing", () =>
  {
    const aegis: ManeuverDefinition = {
      ...strike("aegis", 2), name: "Diabelska Egida", warrior: "devilAegis", effects: [],
      castTime: "Natychmiastowa", cost: { castTime: "Natychmiastowa", essence: 10 },
    };
    const grant: ManeuverDefinition = {
      ...strike("grant", 2), effects: [{ type: "resource", resource: "essence", delta: 10 }],
    };
    const other = strike("other", 2);
    const original = makeSnapshot("A", { maneuvers: [aegis, grant, other] });
    const paired = { kind: "maneuvers", firstId: aegis.id, secondId: grant.id } as const;

    expect(comparisonManeuvers(original)).toEqual([aegis, grant, other]);
    expect(canCompareManeuverPair(original, aegis, grant)).toBe(false);
    expect(canCompareManeuverPair(original, grant, aegis)).toBe(false);
    expect(() => buildVariants(original, paired)).toThrow("wymaga źródła esencji");
    expect(() => buildVariants(original, { ...paired, firstId: grant.id, secondId: aegis.id }))
      .toThrow("wymaga źródła esencji");
    expect(buildVariants(original, paired, true)[0].maneuvers).toEqual([aegis, other]);
    expect(buildVariants(original, { ...paired, secondId: other.id })[0].maneuvers).toEqual([aegis, grant]);

    const funded = { ...original, startingResources: { essence: 10 } };
    expect(canCompareManeuverPair(funded, aegis, grant)).toBe(true);
    expect(buildVariants(funded, paired)[0].maneuvers).toEqual([aegis, other]);
  });

  it("retains the rest of the loadout and isolates each equal-price choice", () =>
  {
    const original = makeSnapshot("A", { maneuvers: [strike("first", 2), strike("second", 2), strike("other", 3)] });
    const [before, after] = buildVariants(original, { kind: "maneuvers", firstId: "first", secondId: "second" });
    expect(before.maneuvers.map(m => m.id)).toEqual(["first", "other"]);
    expect(after.maneuvers.map(m => m.id)).toEqual(["second", "other"]);
    before.maneuvers[1]!.effects.length = 0;
    expect(after.maneuvers[1]!.effects).toHaveLength(1);
    expect(original.maneuvers[2]!.effects).toHaveLength(1);
    expect(original.maneuvers).toHaveLength(3);
    for (const secondId of ["missing", "first", "other"])
      expect(() => buildVariants(original, { kind: "maneuvers", firstId: "first", secondId })).toThrow("tej samej cenie");
  });
});
