import assert from "node:assert/strict";
import { test } from "node:test";
import { designerExamples } from "@/domain/combat-lab/analysis/designer/examples";
import { createRuntime } from "@/domain/combat-lab/engine/CombatState";
import type { Action } from "@/domain/combat-lab/engine/actionEconomy";
import type { ActionPolicy, AttackThreat } from "@/domain/combat-lab/engine/ai/policy";
import { guardTiming, spendGuard } from "./guardTiming";

function threat(expectedDamage: number): AttackThreat
{
  return { window: "zwyczajne", source: "attack", expectedDamage, possibleFollowUp: 0, controlRisk: false };
}

test("V3 reserve uses only the announced threat, current health and maximum health", () =>
{
  assert.equal(spendGuard("reserve", undefined, 4, 40), false);
  assert.equal(spendGuard("reserve", threat(0), -1, 40), false);
  assert.equal(spendGuard("reserve", threat(9), 35, 40), false);
  assert.equal(spendGuard("reserve", threat(10), 35, 40), true);
  assert.equal(spendGuard("reserve", threat(4), 4, 40), true);
  assert.equal(spendGuard("early", threat(0), 35, 40), true);
});

test("only the chosen guard changes, other actions stay available in their original order", () =>
{
  const [a, b] = designerExamples();
  const self = createRuntime(a);
  const target = createRuntime(b);
  const guard: Action = { kind: "maneuver", maneuver: { ...a.maneuvers[0], warrior: "guard" } };
  const alternative: Action = { kind: "maneuver", maneuver: a.maneuvers[1] };
  const actions: Action[] = [{ kind: "pass" }, alternative, guard];
  const base: ActionPolicy = {
    name: "test",
    decide: (_actor, _target, options) => ({ action: options.at(-1)!, reason: "last" }),
    chooseAction: () => { throw new Error("Untraced action"); },
  };
  const weak = { kind: "reaction", threat: threat(1) } as const;
  const reserve = guardTiming(base, guard.maneuver.id, "reserve");
  const early = guardTiming(base, guard.maneuver.id, "early");
  assert.equal(reserve.chooseAction(self, target, actions, weak), alternative);
  assert.equal(reserve.chooseAction(self, target, actions), guard);
  assert.equal(early.chooseAction(self, target, actions.slice(0, 2), weak), alternative);
  assert.equal(early.chooseAction(self, target, [guard, alternative], weak), guard);
  assert.equal(guardTiming(base, "other", "reserve").chooseAction(self, target, actions, weak), guard);
  assert.equal(actions.length, 3);
});
