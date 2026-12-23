import { describe, expect, it } from "vitest";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import type { Action } from "../actionEconomy";
import { legacyValuePolicy, scriptedPolicy, valuePolicy, type ActionContext } from "../ai/policy";
import { createRuntime } from "../CombatState";
import { runCombat } from "../runCombat";
import { declareDefense } from "../warriorRuntime";
import { makeSnapshot } from "./engineFixtures";

const cover: Extract<Action, { kind: "maneuver" }> = {
  kind: "maneuver",
  maneuver: {
    id: "cover", name: "Nagła Zasłona", warrior: "suddenCover", grade: 3, effects: [],
    description: "", price: 1, tags: [], castTime: "Natychmiastowa", cooldown: 0,
    cost: { castTime: "Natychmiastowa" }, hardRequirements: [{ kind: "shield" }],
  },
};
const pass: Action = { kind: "pass" };
const shot: ActionContext = { kind: "shotReaction", distanceST: 5 };

const defenderSnapshot = {
  ...makeSnapshot("defender", { reflexValue: 8, maxHp: 500, maneuvers: [cover.maneuver] }),
  usesShield: true,
};

function shooterSnapshot(precisionValue: number)
{
  return makeSnapshot("shooter", { attackKind: "rangedPhysical", initiativeValue: 30, maxHp: 500, precisionValue });
}

describe("Nagła Zasłona in the value policy", () =>
{
  it.each([
    { reason: "distance holds ST", precision: 7, distanceST: 9, expected: pass },
    { reason: "the maximum result already misses", precision: 2, distanceST: 5, expected: pass },
    { reason: "the minimum result still hits", precision: 9, distanceST: 5, expected: pass },
    { reason: "cover stops the maximum result", precision: 3, distanceST: 5, expected: cover },
    { reason: "cover stops the minimum result", precision: 8, distanceST: 5, expected: cover },
  ])("chooses $expected.kind when $reason", ({ precision, distanceST, expected }) =>
  {
    const defender = createRuntime(defenderSnapshot);
    const attacker = createRuntime(shooterSnapshot(precision));
    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover], { ...shot, distanceST })).toBe(expected);
  });

  it("uses current Precision modifiers and the new maximum face after a die grade change", () =>
  {
    const defender = createRuntime(defenderSnapshot);
    const attacker = createRuntime(shooterSnapshot(2));
    const buff = createDefaultBuffProfile();
    buff.attributes.precision.grade = 1;

    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover], shot)).toBe(pass);
    attacker.activeBuffs.push({ profile: buff, remaining: 1 });
    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover], shot)).toBe(cover);
    buff.attributes.precision.testBonus = 7;
    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover], shot)).toBe(pass);
  });

  it("uses current Reflex modifiers and preserves a reaction when cover is already active", () =>
  {
    const defender = createRuntime(defenderSnapshot);
    const attacker = createRuntime(shooterSnapshot(4));
    const distance = { ...shot, distanceST: 9 };
    const buff = createDefaultBuffProfile();
    buff.attributes.reflex.testBonus = 1;

    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover], distance)).toBe(pass);
    defender.activeBuffs.push({ profile: buff, remaining: 1 });
    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover], distance)).toBe(cover);
    declareDefense(defender, cover.maneuver);
    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover], distance)).toBe(pass);
  });

  it("leaves another positive-value reaction available when cover cannot help", () =>
  {
    const defender = createRuntime(defenderSnapshot);
    const attacker = createRuntime(shooterSnapshot(7));
    const heal: Action = {
      kind: "maneuver",
      maneuver: {
        ...cover.maneuver, warrior: undefined, id: "heal", name: "Opatrunek", hardRequirements: [],
        effects: [{ type: "heal", amount: { amount: 0, grade: 0, bonus: 1 } }],
      },
    };
    defender.currentHp -= 2;

    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover, heal], shot)).toBe(cover);
    expect(valuePolicy.chooseAction(defender, attacker, [pass, cover, heal], { ...shot, distanceST: 9 })).toBe(heal);
  });

  it.each([
    { seed: 0, attackRoll: 9, hit: false },
    { seed: 1, attackRoll: 11, hit: true },
  ])("commits before the roll for seed $seed", ({ seed, attackRoll, hit }) =>
  {
    const log = runCombat(shooterSnapshot(7), defenderSnapshot, { seed, maxRounds: 1, policyB: valuePolicy });
    expect(log.events.find(event => event.kind === "reaction")).toMatchObject({ maneuverId: cover.maneuver.id });
    expect(log.events.find(event => event.kind === "rangedAttack")).toMatchObject({ attackRoll, hit, st: 9, stWithoutCover: 8 });
  });

  it("keeps W9 decisions available to historical and scripted policies", () =>
  {
    const attacker = shooterSnapshot(20);
    const options = { seed: 0, maxRounds: 1, distanceST: 12 };
    const value = runCombat(attacker, defenderSnapshot, { ...options, policyB: valuePolicy });
    const legacy = runCombat(attacker, defenderSnapshot, { ...options, policyB: legacyValuePolicy });
    const scripted = runCombat(attacker, defenderSnapshot, { ...options, policyB: scriptedPolicy([cover.maneuver.name]) });

    expect(value.events.some(event => event.kind === "reaction")).toBe(false);
    expect(legacy.events.find(event => event.kind === "reaction")).toMatchObject({ maneuverId: cover.maneuver.id });
    expect(legacy.events.find(event => event.kind === "rangedAttack")).toMatchObject({ attackRoll: 22, hit: true, st: 12, stWithoutCover: 12 });
    expect(scripted.events.find(e => e.kind === "decision")).toMatchObject({ policy: "scripted", declined: false });
    expect(scripted.events.filter(e => e.kind !== "decision")).toEqual(legacy.events);
    expect(runCombat(attacker, defenderSnapshot, { ...options, legacyW14: true, policyB: scriptedPolicy([cover.maneuver.name]) })).toEqual(legacy);
  });
});
