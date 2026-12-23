import { describe, expect, it } from "vitest";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { COMBAT_RULES_VERSION, DUEL_12_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { canReplay, reproduceFight } from "../../persistence/reproduceFight";
import { runSimulationChunk } from "../../simulation/runSimulation";
import { summarizeCombat } from "../../simulation/summarizeCombat";
import { describeEvent } from "../../replay/describeEvent";
import { HOLD_REACTION, TACTICAL_POLICY_NAMES } from "../ai/policyNames";
import { scriptedPolicy } from "../ai/policy";
import { resolvePolicy } from "../ai/resolvePolicy";
import { runCombat } from "../runCombat";
import { makeOffense, makeSnapshot } from "./engineFixtures";

function move(name: string, amount: number, reaction = false): ManeuverDefinition
{
  const castTime = reaction ? "Natychmiastowa" : "Standardowa";
  return { id: name, name, grade: 1, description: "", tags: [], hardRequirements: [], price: 0,
    cooldown: 1, castTime, cost: { castTime },
    effects: reaction ? [{ type: "stat", mode: "self", parry: amount, duration: 1, roundEnd: true }]
      : [{ type: "damage", damage: { amount: 0, grade: 0, bonus: amount }, damageType: "zwyczajne" }] };
}

const weak = move("Otwarcie", 1);
const strong = move("Drugie", 6);
const guard = move("Osłona", 8, true);
const a = makeSnapshot("A", { initiativeValue: 30, maneuvers: [weak, strong], offense: makeOffense("sword", 1, 3, 10) });
const b = makeSnapshot("B", { maxHp: 120, maneuvers: [guard] });
const config: SavedSimulationConfiguration = {
  a, b, count: 6, seedStart: 9, maxRounds: 1, rulesVersion: COMBAT_RULES_VERSION,
  policyA: { name: "scripted", sequence: [weak.name, strong.name] },
  policyB: { name: "scripted", sequence: [HOLD_REACTION, guard.name] },
};

describe("W14 decision boundaries", () =>
{
  it("uses a separate script cursor for each participant, seed and worker chunk", () =>
  {
    const request = { ...config, policyA: resolvePolicy(config.policyA), policyB: resolvePolicy(config.policyB) };
    const merged = runSimulationChunk(request);
    expect(merged).toEqual([
      ...runSimulationChunk({ ...request, count: 3 }),
      ...runSimulationChunk({ ...request, seedStart: 12, count: 3 }),
    ]);
    for (const result of merged)
    {
      expect(result.maneuverUsage).toEqual({ Otwarcie: 1, Osłona: 1 });
      expect(result).toEqual(summarizeCombat(reproduceFight(JSON.parse(JSON.stringify(config)), result.seed)));
    }
    const both = scriptedPolicy([weak.name, strong.name]);
    const log = runCombat(a, { ...a, id: "B" }, { seed: 1, policyA: both, policyB: both, maxRounds: 1 });
    expect(log.events.filter(e => e.kind === "maneuver").map(e => e.maneuverId)).toEqual([weak.id, weak.id]);
  });

  it("declines the opening deliberately and spends the same slot on the later hit", () =>
  {
    const log = reproduceFight(config, 9);
    const decisions = log.events.filter(e => e.kind === "decision").filter(e => e.phase === "reaction");
    expect(decisions).toMatchObject([
      { declined: true, immediate: true, threat: { expectedDamage: 1, possibleFollowUp: 13.5 } },
      { declined: false, immediate: true, choice: guard.name, threat: { possibleFollowUp: 0 } },
    ]);
    expect(describeEvent(decisions[0]!, id => id)).toContain(HOLD_REACTION);
    expect(log.events.filter(e => e.kind === "reaction")).toHaveLength(1);
  });

  it("identifies a spent slot separately from a voluntary refusal", () =>
  {
    const log = reproduceFight({ ...config, policyB: { name: "scripted", sequence: [guard.name] } }, 9);
    expect(log.events.filter(e => e.kind === "decision" && e.phase === "reaction")).toMatchObject([
      { immediate: true, declined: false },
      { immediate: false, unavailable: true, declined: true, reason: expect.stringContaining("Brak wolnej akcji") },
    ]);
  });

  it("skips a blocked named step and resumes the own-turn sequence after a spent one-use defense", () =>
  {
    const defender = { ...b, maneuvers: [{ ...guard, cooldown: 0 }, strong] };
    const log = runCombat(a, defender, { seed: 10, maxRounds: 2,
      policyA: scriptedPolicy([weak.name]), policyB: scriptedPolicy([guard.name, guard.name, strong.name]) });
    expect(log.events.find(e => e.kind === "decision" && e.unavailable)).toMatchObject({
      reason: expect.stringContaining(guard.name),
    });
    expect(log.events.find(e => e.kind === "maneuver" && e.actorId === "B")).toMatchObject({ maneuverId: strong.id });
  });

  it.each(TACTICAL_POLICY_NAMES)("does not observe a future roll or opponent script with %s", name =>
  {
    const probe = (seed: number, future: string) => reproduceFight({ ...config,
      policyA: { name: "scripted", sequence: [weak.name, future] }, policyB: { name },
    }, seed).events.find(e => e.kind === "decision" && e.phase === "reaction");
    const first = probe(9, weak.name);
    expect(first).toMatchObject({ hp: b.maxHp, threat: { source: "maneuver", expectedDamage: 1 } });
    expect(probe(11, strong.name)).toEqual(first);
  });

  it("does not reserve for an impossible follow-up shot or a full-round maneuver", () =>
  {
    const shot = { ...a, attackKind: "rangedPhysical" as const };
    const probe = (attacker: typeof a, distanceST: number) => reproduceFight({ ...config, a: attacker, distanceST }, 9)
      .events.find(e => e.kind === "decision" && e.phase === "reaction");
    expect(probe(shot, 30)).toMatchObject({ threat: { possibleFollowUp: 0 } });
    expect(probe(shot, 3)).toMatchObject({ threat: { possibleFollowUp: 6.75 } });
    expect(probe({ ...a, maneuvers: [{ ...weak, castTime: "Pełnorundowa", cost: { castTime: "Pełnorundowa" } }] }, 3))
      .toMatchObject({ threat: { possibleFollowUp: 0 } });
  });

  it("preserves duel-12 script advancement and refuses to backdate a tactical profile", () =>
  {
    const old = { ...config, rulesVersion: DUEL_12_RULES_VERSION, policyB: { name: "scripted", sequence: [guard.name] } };
    expect(reproduceFight(old, 9).events.some(e => e.kind === "decision")).toBe(false);
    expect(canReplay({ ...old, policyA: { name: "balanced" } })).toBe(false);
    expect(canReplay({ ...old, policyA: { name: "defensive" } })).toBe(true);
    const withStance = { ...a, stanceOptions: [{ name: "A", baseGrade: 1, variantsByGrade: { 1: [] } }] };
    const first = (rulesVersion: string) => reproduceFight({ ...old, a: withStance, rulesVersion }, 9)
      .events.find(e => e.kind === "maneuver");
    expect(first(DUEL_12_RULES_VERSION)).toMatchObject({ maneuverId: strong.id });
    expect(first(COMBAT_RULES_VERSION)).toMatchObject({ maneuverId: weak.id });
  });
});
