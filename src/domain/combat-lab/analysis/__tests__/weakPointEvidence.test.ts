import { describe, expect, it } from "vitest";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { scriptedPolicy } from "../../engine/ai/policy";
import { makeDefense, makeOffense, makeSnapshot } from "../../engine/__tests__/engineFixtures";
import { runCombat } from "../../engine/runCombat";
import { collectAbilityEvidence } from "../abilityEvidence";

const weakPoint: ManeuverDefinition = {
  id: "weak-point", name: "Cios W Słaby Punkt", warrior: "weakPoint", grade: 1,
  castTime: "Standardowa", cost: { castTime: "Standardowa" }, cooldown: 4, price: 4,
  effects: [], tags: [], hardRequirements: [], description: "",
};

function fight(attackKind: "melee" | "rangedPhysical", immunity: number, precisionValue = 100)
{
  const actor = makeSnapshot("A", {
    attackKind, precisionValue, offense: makeOffense("weapon", 1, 3, 2),
    maneuvers: [weakPoint], initiativeValue: 30, maxHp: 180,
  });
  const target = makeSnapshot("B", {
    defense: makeDefense("armor", { immunity }), barrier: 100, maxHp: 180, reflexValue: 30,
  });
  const log = runCombat(actor, target, { seed: 1, maxRounds: 1, policyA: scriptedPolicy([weakPoint.name]) });
  const hitIndex = log.events.findIndex(event =>
    (event.kind === "attack" || event.kind === "rangedAttack") && event.actorId === actor.id);
  const event = log.events[hitIndex];
  const observations = collectAbilityEvidence(log, [actor, target]).find(row => row.id === weakPoint.id)?.observations;
  return { event, hitIndex, observations };
}

describe("Cios W Słaby Punkt evidence", () => {
  it.each(["melee", "rangedPhysical"] as const)("identifies a resolved %s hit that removed no dice", attackKind => {
    const { event, hitIndex, observations } = fight(attackKind, 0);
    expect(event).toMatchObject(attackKind === "melee"
      ? { kind: "attack", immunityDice: 0 }
      : { kind: "rangedAttack", hit: true, immunityRemoved: 0 });
    expect(observations).toContainEqual(expect.objectContaining({
      eventIndex: hitIndex, kind: "limited", detail: "weak-point-no-removed-dice",
    }));
    expect(observations).not.toContainEqual(expect.objectContaining({ kind: "effect" }));
  });

  it("reports a missed shot independently of immunity", () => {
    const { event, hitIndex, observations } = fight("rangedPhysical", 0, 0);
    expect(event).toMatchObject({ kind: "rangedAttack", hit: false });
    expect(observations).toContainEqual(expect.objectContaining({
      eventIndex: hitIndex, kind: "failed", detail: "weak-point-missed",
    }));
    expect(observations).not.toContainEqual(expect.objectContaining({ detail: "weak-point-no-removed-dice" }));
  });

  it("confirms a rolled phantom die even when the barrier prevents HP loss", () => {
    const { event, hitIndex, observations } = fight("melee", 3);
    expect(event).toMatchObject({
      remainingHp: 180, assassinDice: { weakPoint: { grade: 2, removedDice: 1, faces: [3] } },
    });
    expect(observations).toContainEqual(expect.objectContaining({
      eventIndex: hitIndex, kind: "effect", detail: "weak-point-dice",
    }));
    expect(observations).not.toContainEqual(expect.objectContaining({ detail: "weak-point-no-removed-dice" }));
  });
});
