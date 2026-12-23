import { describe, expect, it } from "vitest";
import { availableReactiveManeuvers, recordAction, type Action } from "../actionEconomy";
import { tacticalPolicy } from "../ai/tacticalPolicy";
import type { ActionContext } from "../ai/policy";
import { resolvePolicy } from "../ai/resolvePolicy";
import { createRuntime } from "../CombatState";
import { makeSnapshot } from "./engineFixtures";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";

const pass: Action = { kind: "pass" };

function maneuver(id: string, effects: Effect[], castTime: ManeuverDefinition["castTime"] = "Standardowa"): Extract<Action, { kind: "maneuver" }>
{
  return { kind: "maneuver", maneuver: {
    id, name: id, description: "", grade: 1, price: 1, tags: [], effects,
    castTime, cooldown: 0, cost: { castTime }, hardRequirements: [],
  } };
}

const parry = { type: "stat", mode: "self", parry: 8, duration: 1, roundEnd: true } satisfies Effect;
const protect = maneuver("Osłona", [parry], "Natychmiastowa");
const cover = { ...protect, maneuver: { ...protect.maneuver, effects: [], warrior: "suddenCover" as const } };

function reaction(expectedDamage: number, possibleFollowUp: number, controlRisk = false): ActionContext
{
  return { kind: "reaction", threat: { window: "zwyczajne", source: "maneuver", expectedDamage, possibleFollowUp, controlRisk } };
}

describe("W14 tactical policies", () =>
{
  it("chooses distinct priorities using the same options and weights healing by health", () =>
  {
    const self = createRuntime(makeSnapshot("fighter", { maxHp: 30 }));
    const opponent = createRuntime(makeSnapshot("rival"));
    self.currentHp = 12;
    const strike = maneuver("Natarcie", [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 7 }, damageType: "zwyczajne" }]);
    const heal = maneuver("Opatrunek", [{ type: "heal", amount: { amount: 0, grade: 0, bonus: 5 } }]);
    const control = maneuver("Zakłócenie", [{ type: "chance", chance: 35, then: [{ type: "control", control: "stun", duration: 1 }] }]);
    const options = [pass, strike, heal, control];
    expect(tacticalPolicy("aggressive").chooseAction(self, opponent, options)).toBe(strike);
    expect(tacticalPolicy("tacticalDefense").chooseAction(self, opponent, options)).toBe(heal);
    expect(tacticalPolicy("control").chooseAction(self, opponent, options)).toBe(control);
    self.currentHp = self.snapshot.maxHp;
    expect(tacticalPolicy("tacticalDefense").chooseAction(self, opponent, options)).not.toBe(heal);
  });

  it("saves the immediate slot against a weaker opening and spends it against the follow-up", () =>
  {
    const self = createRuntime(makeSnapshot("fighter", { maneuvers: [protect.maneuver] }));
    const opponent = createRuntime(makeSnapshot("rival"));
    const policy = tacticalPolicy("conserve");
    const options = [pass, ...availableReactiveManeuvers(self, "zwyczajne")];
    const before = structuredClone(self);
    expect(policy.decide?.(self, opponent, options, reaction(2, 14))).toMatchObject({
      action: pass, alternative: "Osłona",
    });
    expect(policy.chooseAction(self, opponent, options, reaction(2, 0))).toEqual(protect);
    expect(policy.chooseAction(self, opponent, options, reaction(8, 14))).toEqual(protect);
    expect(policy.chooseAction(self, opponent, options, reaction(14, 0))).toEqual(protect);
    expect(self).toEqual(before);
    recordAction(self, protect);
    expect(availableReactiveManeuvers(self, "zwyczajne")).toEqual([]);
  });

  it("protects a turn when an immediate hit could stop the defender before the next threat", () =>
  {
    const self = createRuntime(makeSnapshot("fighter"));
    const opponent = createRuntime(makeSnapshot("rival"));
    self.currentHp = 3;
    expect(tacticalPolicy("conserve").chooseAction(self, opponent, [pass, protect], reaction(10, 14))).toBe(protect);
  });

  it("declines cover against a shot that cannot hit and can reserve it against an unlikely hit", () =>
  {
    const self = createRuntime({ ...makeSnapshot("fighter", { reflexValue: 8 }), usesShield: true });
    const opponent = createRuntime(makeSnapshot("shooter", { attackKind: "rangedPhysical", precisionValue: 2 }));
    const shot: ActionContext = {
      kind: "shotReaction", distanceST: 5,
      threat: { window: "shot", source: "attack", expectedDamage: 14, possibleFollowUp: 12, controlRisk: false },
    };
    expect(tacticalPolicy("tacticalDefense").chooseAction(self, opponent, [pass, cover], shot)).toBe(pass);
    const unlikely = createRuntime(makeSnapshot("shooter", { attackKind: "rangedPhysical", precisionValue: 3 }));
    expect(tacticalPolicy("tacticalDefense").chooseAction(self, unlikely, [pass, cover], shot)).toBe(cover);
    expect(tacticalPolicy("conserve").chooseAction(self, unlikely, [pass, cover], shot)).toBe(pass);
  });

  it("values immunity only against a physical attack with removable dice", () =>
  {
    const self = createRuntime(makeSnapshot("fighter"));
    const opponent = createRuntime(makeSnapshot("rival"));
    const immunity = maneuver("Niewrażliwość", [{ type: "stat", mode: "self", immunity: 1, duration: 1 }], "Natychmiastowa");
    const policy = tacticalPolicy("tacticalDefense");
    const options = [pass, immunity];
    expect(policy.chooseAction(self, opponent, options, reaction(12, 0))).toBe(pass);
    expect(policy.chooseAction(self, opponent, options, {
      kind: "reaction", threat: { window: "zwyczajne", source: "attack", expectedDamage: 12, possibleFollowUp: 0, controlRisk: false },
    })).toBe(immunity);
  });

  it("uses the current stance as the baseline and varies stance choice by profile", () =>
  {
    const offense = { name: "Natarcie", baseGrade: 1, variantsByGrade: { 1: [
      { type: "stat", mode: "self", damage: 3, duration: 0 } satisfies Effect,
    ] } };
    const defense = { name: "Osłona", baseGrade: 1, variantsByGrade: { 1: [parry] } };
    const self = createRuntime({ ...makeSnapshot("fighter"), stance: offense });
    const opponent = createRuntime(makeSnapshot("rival"));
    const switchStance: Action = { kind: "stanceChange", stance: defense };
    expect(tacticalPolicy("aggressive").chooseAction(self, opponent, [pass, switchStance])).toBe(pass);
    expect(tacticalPolicy("tacticalDefense").chooseAction(self, opponent, [pass, switchStance])).toBe(switchStance);
  });

  it.each(["aggressive", "tacticalDefense", "balanced", "control", "conserve"] as const)("resolves serialized %s", name =>
  {
    expect(resolvePolicy({ name })).toMatchObject({ name, decide: expect.any(Function) });
  });
});
