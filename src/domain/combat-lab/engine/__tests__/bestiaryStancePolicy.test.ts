import { describe, expect, it } from "vitest";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { availableProactiveManeuvers, type Action } from "../actionEconomy";
import { bestiaryValue } from "../ai/bestiaryValue";
import { scriptedManeuverPhase } from "../ai/decisionPhase";
import { greedyDamagePolicy, scriptedPolicy, valuePolicy, type ActionContext } from "../ai/policy";
import { projectStanceManeuver } from "../ai/stanceProjection";
import { tacticalPolicy } from "../ai/tacticalPolicy";
import { createRuntime } from "../CombatState";
import { runCombat } from "../runCombat";
import { makeOffense, makeSnapshot } from "./engineFixtures";

function maneuver(warrior: "flash" | "perfection" | "dissonanceShot"): ManeuverDefinition
{
  const castTime = warrior === "flash" ? "Natychmiastowa" : "Standardowa";
  return {
    id: warrior, name: warrior, warrior, castTime, grade: 1, cost: { castTime }, cooldown: 5,
    description: "", effects: [], tags: [], hardRequirements: [], price: 1,
  };
}

const guard = { name: "guard", baseGrade: 1, variantsByGrade: { 1: [
  { type: "stat", mode: "self", duration: 0, resistance: 1 },
], 2: [
  { type: "stat", mode: "self", duration: 0, resistance: 6 },
  { type: "damage", damage: { amount: 0, grade: 0, bonus: 100 }, damageType: "śmiertelne" },
] } } satisfies { name: string; baseGrade: number; variantsByGrade: Record<number, Effect[]> };

function flat(bonus: number)
{
  const offense = makeOffense("flat", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

describe("M11.5 stance policy", () =>
{
  it("raises defensive passives for a declared hit without consuming rolls, state, or turn effects", () =>
  {
    const self = createRuntime({ ...makeSnapshot("A"), stance: guard });
    const opponent = createRuntime(makeSnapshot("B", { offense: makeOffense("hit", 1, 3, 10) }));
    const before = structuredClone([self, opponent]);
    const flash = maneuver("flash");
    const options: Action[] = [{ kind: "pass" }, { kind: "maneuver", maneuver: flash }];
    const incoming: ActionContext = { kind: "reaction", threat: {
      window: "zwyczajne", source: "attack", expectedDamage: 10, possibleFollowUp: 0, controlRisk: false,
    } };
    expect(scriptedManeuverPhase(flash)).toBe("beforeAttack");
    expect(valuePolicy.chooseAction(self, opponent, options, incoming)).toBe(options[1]);
    expect(tacticalPolicy("tacticalDefense").chooseAction(self, opponent, options, incoming)).toBe(options[1]);
    expect([self, opponent]).toEqual(before);
  });

  it("accounts for newly forbidden attacks when projecting the Perfekcja stance", () =>
  {
    const opponent = createRuntime(makeSnapshot("B"));
    const defenseOnly = { name: "Pełna Defensywna", baseGrade: 1, variantsByGrade: { 1: [
      { type: "forbidAction", action: "attack", duration: 0 } satisfies Effect,
    ] } };
    const self = createRuntime({ ...makeSnapshot("A"), perfectionStance: defenseOnly });
    const before = structuredClone(self);
    const projected = projectStanceManeuver(self, opponent, "perfection");
    expect(projected.secondaryStance?.mode).toBe(defenseOnly);
    expect(projected.forbiddenActions).toMatchObject([{ action: "attack", modeSlot: "stance" }]);
    expect(bestiaryValue(self, opponent, maneuver("perfection"), true, 5)).toBeLessThan(0);
    expect(self).toEqual(before);
  });

  it("credits the loss of stance passives on a zero-loss shot and respects an unbeatable Balance result", () =>
  {
    const self = createRuntime(makeSnapshot("A", {
      attackKind: "rangedPhysical", precisionValue: 30, offense: makeOffense("bow", 1, 2),
    }));
    const snapshot = { ...makeSnapshot("B", { barrier: 100 }), perfectionStance: guard };
    const opponent = projectStanceManeuver(createRuntime(snapshot), self, "perfection");
    const before = structuredClone(opponent);
    const shot = maneuver("dissonanceShot");
    expect(bestiaryValue(self, opponent, shot, true, 5)).toBeCloseTo(0.5);
    expect(bestiaryValue(self, opponent, shot, false, 5)).toBe(0);
    expect(bestiaryValue(self, { ...opponent, snapshot: { ...snapshot, balance: { grade: 3, bonus: 10 } } },
      shot, true, 5)).toBe(0);
    expect(opponent).toEqual(before);
  });

  it("holds the scripted Flash step for a legal reaction when the owner's attack is banned", () =>
  {
    const ban = { type: "forbidAction", action: "attack", duration: 0 } satisfies Effect;
    const self = makeSnapshot("A", { initiativeValue: 30, maneuvers: [maneuver("flash")] });
    const defender = { ...self, stance: {
      ...guard, variantsByGrade: { 1: [...guard.variantsByGrade[1], ban], 2: [...guard.variantsByGrade[2], ban] },
    } };
    const opponent = makeSnapshot("B", { offense: flat(10) });
    const { events } = runCombat(defender, opponent, {
      seed: 0, maxRounds: 1, policyA: scriptedPolicy(["flash", "perfection"]),
    });

    expect(events.filter(event => event.kind === "maneuver")).toHaveLength(0);
    expect(events.find(event => event.kind === "reaction")).toMatchObject({ actorId: "A", maneuverId: "flash" });
    expect(events.find(event => event.kind === "attack")).toMatchObject({ actorId: "B", dealt: 4 });
  });

  it("offers proactive Flash with a legal immediate spell while reloading, but preserves a full-round spell", () =>
  {
    const self = makeSnapshot("A", { attackKind: "rangedPhysical", maneuvers: [maneuver("flash")] });
    const spell = { id: "spell", name: "Spell", offense: flat(6), costEssence: 0, cooldown: 1 };
    const spellStance = { name: "Spell damage", baseGrade: 1, variantsByGrade: {
      1: [{ type: "stat", mode: "self", duration: 1, damage: 1 } satisfies Effect],
      2: [{ type: "stat", mode: "self", duration: 1, damage: 8 } satisfies Effect],
    } };
    const runtime = createRuntime({ ...self, precision: { ...self.precision, value: 30 }, stance: spellStance });
    const opponent = createRuntime(makeSnapshot("B", { offense: flat(0) }));
    runtime.reloadTurns = 1;
    expect(availableProactiveManeuvers(runtime)).toEqual([]);
    runtime.snapshot.spells = [{ ...spell, castTime: "Pełnorundowa" }];
    expect(availableProactiveManeuvers(runtime)).toEqual([]);
    runtime.snapshot.spells = [{ ...spell, castTime: "Natychmiastowa" }];
    const choices = availableProactiveManeuvers(runtime);
    expect(choices).toMatchObject([{ maneuver: { warrior: "flash" } }]);
    expect(valuePolicy.chooseAction(runtime, opponent, [{ kind: "pass" }, ...choices],
      { kind: "beforeAttack", distanceST: 8 })).toBe(choices[0]);
  });

  it("uses the actual unavoidable declaration when a value-policy fighter considers Flash", () =>
  {
    const defender = { ...makeSnapshot("A", { maneuvers: [maneuver("flash")] }), stance: guard };
    const unavoidable: ManeuverDefinition = {
      ...maneuver("perfection"), id: "unavoidable", name: "Unavoidable", warrior: undefined,
      castTime: "Pełnorundowa", cost: { castTime: "Pełnorundowa" },
      effects: [{ type: "damage", damageType: "nieuchronne", damage: { amount: 0, grade: 0, bonus: 6 } }],
    };
    const opponent = makeSnapshot("B", { initiativeValue: 30, offense: flat(20), maneuvers: [unavoidable] });
    const { events } = runCombat(defender, opponent, {
      seed: 0, maxRounds: 1, policyA: valuePolicy, policyB: scriptedPolicy(["Unavoidable"]),
    });

    expect(events.find(event => event.kind === "damage")).toMatchObject({ amount: 6 });
    expect(events.some(event => event.kind === "reaction")).toBe(false);
  });

  it("uses the actual spell test to decline a useless Flash reaction", () =>
  {
    const defender = { ...makeSnapshot("A", { maneuvers: [maneuver("flash")] }), stance: guard };
    const opponent = {
      ...makeSnapshot("B", { initiativeValue: 30, precisionValue: 0, offense: flat(0) }),
      spells: [{ id: "spell", name: "Spell", offense: flat(20), costEssence: 0, cooldown: 1, castTime: "Natychmiastowa" as const }],
    };
    const { events } = runCombat(defender, opponent, {
      seed: 0, maxRounds: 1, distanceST: 8, policyA: valuePolicy, policyB: greedyDamagePolicy,
    });

    expect(events.find(event => event.kind === "spellCast")).toMatchObject({ hit: false, st: 8 });
    expect(events.some(event => event.kind === "reaction")).toBe(false);
  });

  it.each([greedyDamagePolicy, valuePolicy, tacticalPolicy("balanced")])(
    "uses the configured distance for proactive Flash with $name", policyA =>
  {
    const stance = { name: "offense", baseGrade: 1, variantsByGrade: {
      1: [{ type: "stat", mode: "self", duration: 1, physicalDamage: 1 } satisfies Effect],
      2: [{ type: "stat", mode: "self", duration: 1, physicalDamage: 8 } satisfies Effect],
    } };
    const archer = { ...makeSnapshot("A", { attackKind: "rangedPhysical", initiativeValue: 30,
      offense: flat(10), maneuvers: [maneuver("flash")] }), stance };
    const opponent = makeSnapshot("B", { offense: flat(0) });
    const options = { seed: 0, maxRounds: 1, policyA };
    const normal = runCombat(archer, opponent, { ...options, distanceST: 5 });
    const distant = runCombat(archer, opponent, { ...options, distanceST: 8 });

    expect(normal.events.find(event => event.kind === "maneuver")).toMatchObject({ maneuverId: "flash" });
    expect(distant.events.some(event => event.kind === "maneuver" || event.kind === "reaction")).toBe(false);
    expect(distant.events.find(event => event.kind === "rangedAttack")).toMatchObject({ hit: false, st: 8 });
  });

  it.each([valuePolicy, tacticalPolicy("balanced")])("prices a lost attack when picking a new secondary stance with $name", policyA =>
  {
    const stance = { name: "Primary", baseGrade: 1, variantsByGrade: { 1: [
      { type: "stat", mode: "self", duration: 1, physicalDamage: 8 } satisfies Effect,
    ] } };
    const perfectionStance = { name: "Secondary", baseGrade: 1, variantsByGrade: { 1: [
      { type: "stat", mode: "self", duration: 1, physicalDamage: 1 } satisfies Effect,
    ] } };
    const fullDefense = { name: "Pełna Defensywna", baseGrade: 1, variantsByGrade: { 1: [
      { type: "forbidAction", action: "attack", duration: 0 } satisfies Effect,
      { type: "stat", mode: "self", duration: 1, resistance: 5 } satisfies Effect,
    ] } };
    const subject = { ...makeSnapshot("A", { initiativeValue: 30, maxHp: 500, offense: flat(40), maneuvers: [maneuver("perfection")] }),
      stance, perfectionStance, stanceOptions: [fullDefense] };
    const opponent = makeSnapshot("B", { maxHp: 500, offense: flat(6) });
    const { events } = runCombat(subject, opponent, { seed: 0, maxRounds: 2, policyA });

    expect(events.find(event => event.kind === "maneuver")).toMatchObject({ maneuverId: "perfection" });
    expect(events.filter(event => event.kind === "attack" && event.actorId === "A"))
      .toMatchObject([{ raw: 49 }, { raw: 49 }]);
    expect(events.some(event => event.kind === "stanceChange")).toBe(false);
  });
});
