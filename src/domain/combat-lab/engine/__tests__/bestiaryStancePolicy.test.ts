import { describe, expect, it } from "vitest";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import type { Action } from "../actionEconomy";
import { bestiaryValue } from "../ai/bestiaryValue";
import { scriptedManeuverPhase } from "../ai/decisionPhase";
import { valuePolicy, type ActionContext } from "../ai/policy";
import { projectStanceManeuver } from "../ai/stanceProjection";
import { tacticalPolicy } from "../ai/tacticalPolicy";
import { createRuntime } from "../CombatState";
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
});
