import { describe, expect, it } from "vitest";
import type { ContestedTestEffect, Effect, SkillRef, TestSide } from "@/domain/combat-lab/effects/Effect";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { ActionPolicy } from "../ai/policy";
import { describeEvent } from "../../replay/describeEvent";
import { runCombat } from "../runCombat";
import { hasForcedTest } from "../opponentMemory";
import { makeOffense, makeSnapshot } from "./engineFixtures";

const fencing: SkillRef = { group: "attributes", key: "fencing" };
const strength: SkillRef = { group: "characteristics", key: "strength" };
const reflex: SkillRef = { group: "attributes", key: "reflex" };

function pool(skill: SkillRef, modifier = 0): TestSide
{
  return { pool: [{ anyOf: [skill] }], modifier };
}

function contest(defender: TestSide, initiatorModifier: number, onWin: Effect[] = []): ContestedTestEffect
{
  return { type: "contested", attacker: pool(fencing, initiatorModifier), defender, onWin };
}

function maneuver(effects: Effect[], castTime: ManeuverDefinition["castTime"] = "Standardowa", name = "Test maneuver"): ManeuverDefinition
{
  return {
    id: name, name, grade: 1, description: "", price: 1, tags: [], castTime,
    cost: { castTime }, hardRequirements: [], effects,
  };
}

function fighter(id: string, initiativeValue: number, maneuvers: ManeuverDefinition[] = [])
{
  const offense = makeOffense(`${id}-offense`, 0, 3);
  offense.damageBonus.bonus = 10;
  return makeSnapshot(id, { maxHp: 200, offense, initiativeValue, maneuvers });
}

const takeManeuver: ActionPolicy =
{
  name: "take offered maneuver",
  chooseAction(_self, _opponent, options)
  {
    return options.find(action => action.kind === "maneuver") ?? options[0]!;
  },
};

const options = { seed: 2, maxRounds: 3, policyA: takeManeuver, policyB: takeManeuver };

describe("forced test coverage", () =>
{
  it("finds potential opponent tests in nested maneuver and mode effects", () =>
  {
    const source = {
      ...fighter("initiator", 20, [maneuver([{
        type: "chance", chance: 50, then: [
          { type: "when", condition: { kind: "opponentCharging" }, then: [contest({ pool: [{ anyOf: [reflex, fencing] }] }, 0)] },
        ],
      }])]),
      state: {
        name: "Test state", baseGrade: 1,
        variantsByGrade: { 1: [
          { type: "save", pool: pool(strength), st: 7, onFail: [] },
        ] satisfies Effect[] },
      },
    };
    expect(hasForcedTest(source, "fencing")).toBe(true);
    expect(hasForcedTest(source, "strength")).toBe(true);
  });

  it("excludes self tests and descendants that inherit self targeting", () =>
  {
    const source = fighter("initiator", 20, [maneuver([
      { type: "save", pool: pool(fencing), st: 7, onFail: [contest(pool(strength), 0)], who: "self" },
      { ...contest(pool(reflex), 0, [contest(pool(fencing), 0)]), onWinTarget: "self" },
    ])]);
    expect(hasForcedTest(source, "fencing")).toBe(false);
    expect(hasForcedTest(source, "strength")).toBe(false);
  });

  it("excludes empty snapshots and maneuvers disabled for simulation", () =>
  {
    const source = fighter("initiator", 20);
    const disabled = { ...maneuver([contest(pool(fencing), 25)]), simulatable: false };
    expect(hasForcedTest(source, "fencing")).toBe(false);
    expect(hasForcedTest({ ...source, maneuvers: [disabled] }, "fencing")).toBe(false);
  });
});

describe("opponent memory perks", () =>
{
  it.each([
    { skill: fencing, initiatorModifier: -30 },
    { skill: strength, initiatorModifier: 30 },
    { skill: reflex, initiatorModifier: 30 },
    { skill: reflex, initiatorModifier: -30 },
  ])("ignores the wrong result or the wrong skill ($skill.key, initiator modifier $initiatorModifier)", ({ skill, initiatorModifier }) =>
  {
    const source = fighter("initiator", 20, [maneuver([contest(pool(skill), initiatorModifier)])]);
    const target = { ...fighter("recipient", 0), riposte: 2, steelResistance: 3 };
    const log = runCombat(source, target, options);
    const test = log.events.find(event => event.kind === "contestedTest");
    expect(test).toMatchObject({ win: initiatorModifier > 0 });
    expect(test).not.toHaveProperty("opponentPerk");
    const attacks = log.events.filter(event => event.kind === "attack");
    expect(attacks).toHaveLength(6);
    expect(attacks.every(event => event.raw === 10 && event.dealt === 10)).toBe(true);
  });

  it.each([
    { skill: fencing, modifier: 30, perk: "riposte", rank: 2 },
    { skill: strength, modifier: -30, perk: "steelResistance", rank: 3 },
  ])("logs $perk only for the recipient of the contested test", ({ skill, modifier, perk, rank }) =>
  {
    const source = fighter("card", 20, [maneuver([contest(pool(skill), modifier)])]);
    const target = { ...fighter("card", 0), riposte: 2, steelResistance: 3 };
    const log = runCombat(source, target, options);
    const test = log.events.find(event => event.kind === "contestedTest");
    expect(test).toMatchObject({
      sourceId: "card:A", targetId: "card:B",
      opponentPerk: { perk, rank, initiatorId: "card:A", wearerId: "card:B" },
    });
    expect(describeEvent(test!, id => id)).toContain("card:B wobec card:A");
    expect(describeEvent(test!, id => id)).toContain("moment i premia do rozliczenia ręcznego");
    const attacks = log.events.filter(event => event.kind === "attack");
    expect(attacks).toHaveLength(6);
    expect(attacks.every(event => event.raw === 10 && event.dealt === 10)).toBe(true);
  });

  it.each([
    { skill: fencing, st: 30, perk: "riposte", rank: 2 },
    { skill: strength, st: 1, perk: "steelResistance", rank: 3 },
  ])("records the initiator of an opponent-imposed save ($perk)", ({ skill, st, perk, rank }) =>
  {
    const source = fighter("initiator", 20, [maneuver([{ type: "save", pool: pool(skill), st, onFail: [] }])]);
    const target = { ...fighter("recipient", 0), riposte: 2, steelResistance: 3 };
    const log = runCombat(source, target, options);
    expect(log.events.find(event => event.kind === "saveTest")).toMatchObject({
      targetId: "recipient",
      opponentPerk: { perk, rank, initiatorId: "initiator", wearerId: "recipient" },
    });
  });

  it("uses the chosen skill in a pool with alternatives", () =>
  {
    const source = fighter("initiator", 20, [maneuver([
      contest({ pool: [{ anyOf: [fencing, reflex] }] }, 50),
      contest({ pool: [{ anyOf: [strength, reflex] }] }, -50),
    ])]);
    const target = { ...fighter("recipient", 0), riposte: 2, steelResistance: 3 };
    target.skills.attributes.reflex.value = 25;
    const log = runCombat(source, target, options);
    const testEvents = log.events.filter(event => event.kind === "contestedTest");
    expect(testEvents.map(event => event.win)).toEqual([true, false]);
    expect(testEvents.every(event => !("opponentPerk" in event))).toBe(true);
  });

  it("ignores a combatant's own test, including an explicit self save", () =>
  {
    const source = {
      ...fighter("initiator", 20, [maneuver([
        contest(pool(fencing, 30), 0),
        { type: "save", pool: pool(fencing), st: 30, onFail: [], who: "self" },
        { type: "save", pool: pool(strength), st: 1, onFail: [], who: "self" },
      ])]),
      riposte: 2,
      steelResistance: 3,
    };
    const log = runCombat(source, fighter("opponent", 0), options);
    expect(log.events.find(event => event.kind === "contestedTest")).toMatchObject({ win: false });
    expect(log.events.filter(event => event.kind === "saveTest").map(event => event.failed)).toEqual([true, false]);
    expect(log.events.some(event => "opponentPerk" in event)).toBe(false);
    const attacks = log.events.filter(event => event.kind === "attack");
    expect(attacks).toHaveLength(6);
    expect(attacks.every(event => event.raw === 10 && event.dealt === 10)).toBe(true);
  });

  it("does not grant the perk from a maneuver called Riposta", () =>
  {
    const source = fighter("initiator", 20, [maneuver([contest(pool(fencing), 30)])]);
    const target = fighter("recipient", 0, [maneuver([
      { type: "damage", damage: { amount: 0, grade: 0, bonus: 4 }, damageType: "zwyczajne" },
    ], "Natychmiastowa", "Riposta")]);
    const log = runCombat(source, target, options);
    expect(log.events.find(event => event.kind === "reaction")).toMatchObject({ maneuverName: "Riposta" });
    expect(log.events.some(event => "opponentPerk" in event)).toBe(false);
    expect(log.events.find(event => event.kind === "damage")).toMatchObject({ sourceId: "recipient", amount: 4 });
    expect(log.events.filter(event => event.kind === "attack" && event.actorId === "recipient"))
      .toMatchObject([{ raw: 10, dealt: 10 }, { raw: 10, dealt: 10 }, { raw: 10, dealt: 10 }]);
  });
});
