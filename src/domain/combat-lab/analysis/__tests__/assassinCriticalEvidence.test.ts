import { describe, expect, it } from "vitest";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { scriptedPolicy } from "../../engine/ai/policy";
import { makeOffense, makeSnapshot } from "../../engine/__tests__/engineFixtures";
import { runCombat } from "../../engine/runCombat";
import { resolveAttack } from "../../engine/resolveAttack";
import { describeEvent } from "../../replay/describeEvent";
import { collectAbilityEvidence } from "../abilityEvidence";

function attackManeuver(warrior: "allIn" | "deadlyPrecision", grade: number): ManeuverDefinition
{
  return {
    id: warrior, name: warrior, warrior, castTime: "Standardowa", cost: { castTime: "Standardowa" }, grade,
    effects: [], cooldown: 0, tags: [], hardRequirements: [], description: "", price: 1,
  };
}

describe("assassin critical evidence", () => {
  it("does not credit a critical from an unchanged secondary weapon", () => {
    const offense = makeOffense("two weapons", 1, 3, 2);
    offense.leadingWeapon.critical = { power: 3, range: 0 };
    offense.secondaryWeapon = {
      amount: 1, grade: 4, bonus: 0, isPhantom: false, critical: { power: 4, range: 7 },
    };
    const maneuver = attackManeuver("deadlyPrecision", 1);
    const actor = makeSnapshot("A", { offense, maneuvers: [maneuver], initiativeValue: 30, maxHp: 180,
      attributes: { artifice: { grade: 4, value: 4, bonus: 0, testBonus: 20 } },
    });
    const target = makeSnapshot("B", { maxHp: 180 });
    const normal = resolveAttack(actor, target, () => .1);
    expect(resolveAttack(actor, target, () => .1, { assassinDice: { criticalPowerOverride: 4 } })).toMatchObject({
      raw: normal.raw, critical: true, assassinDice: { criticalImpact: { gained: 0, lost: 0 } },
    });
    const log = runCombat(actor, target, { seed: 5, maxRounds: 1, policyA: scriptedPolicy([maneuver.name]) });
    const hit = log.events.find(event => event.kind === "attack" && event.actorId === actor.id);
    expect(hit).toMatchObject({ critical: true, assassinDice: { criticalImpact: { gained: 0, lost: 0 } } });
    const evidence = collectAbilityEvidence(log, [actor, target]).find(row => row.id === maneuver.id)?.observations;
    expect(evidence).toContainEqual(expect.objectContaining({ kind: "capacity", detail: "critical-profile" }));
    expect(evidence).not.toContainEqual(expect.objectContaining({ kind: "effect" }));
  });

  it("records a lost critical as a cost and preserves the ordinary one-weapon critical receipt", () => {
    const offense = makeOffense("one weapon", 1, 3, 2);
    offense.leadingWeapon.critical = { power: 3, range: 2 };
    const maneuver = attackManeuver("allIn", 2);
    const actor = makeSnapshot("A", { offense, maneuvers: [maneuver], initiativeValue: 30, maxHp: 180 });
    const target = makeSnapshot("B", { maxHp: 180 });
    const policyA = scriptedPolicy([maneuver.name]);
    const lost = runCombat(actor, target, { seed: 1, maxRounds: 1, policyA });
    const lostHit = lost.events.find(event => event.kind === "attack" && event.actorId === actor.id)!;
    expect(lostHit).toMatchObject({ critical: false, assassinDice: { criticalImpact: { gained: 0, lost: 3 } } });
    expect(describeEvent(lostHit, id => id)).toContain("utracone obrażenia krytyczne −3");
    const lostEvidence = collectAbilityEvidence(lost, [actor, target]).find(row => row.id === maneuver.id)?.observations;
    expect(lostEvidence).toContainEqual(expect.objectContaining({ kind: "cost", detail: "critical-damage-lost" }));
    expect(lostEvidence).not.toContainEqual(expect.objectContaining({ kind: "effect" }));

    const gained = runCombat(actor, target, { seed: 7, maxRounds: 1, policyA });
    const gainedHit = gained.events.find(event => event.kind === "attack" && event.actorId === actor.id);
    expect(gainedHit).toMatchObject({ critical: true, assassinDice: { allIn: { rank: 2 } } });
    expect(gainedHit).not.toHaveProperty("assassinDice.criticalImpact");
    const gainedEvidence = collectAbilityEvidence(gained, [actor, target]).find(row => row.id === maneuver.id)?.observations;
    expect(gainedEvidence).toContainEqual(expect.objectContaining({ kind: "effect", detail: "critical-triggered" }));
  });

  it("uses the retained faces on the explicit warrior dice path", () => {
    const offense = makeOffense("one weapon", 1, 3, 2);
    offense.leadingWeapon.critical = { power: 3, range: 2 };
    const actor = makeSnapshot("A", { offense });
    const target = makeSnapshot("B");
    expect(resolveAttack(actor, target, () => .8, { warriorDice: { echo: true }, assassinDice: { allInRank: 2 } }))
      .toMatchObject({ critical: false, assassinDice: { criticalImpact: { gained: 0, lost: 3 } } });
  });

  it("does not credit a critical hit as a benefit when the same blow loses more critical damage", () => {
    const offense = makeOffense("three weapon dice", 3, 3, 2);
    offense.leadingWeapon.critical = { power: 7, range: 3 };
    const maneuver = attackManeuver("allIn", 3);
    const actor = makeSnapshot("A", { offense, maneuvers: [maneuver], initiativeValue: 30, maxHp: 180 });
    const target = makeSnapshot("B", { maxHp: 180 });
    const log = runCombat(actor, target, { seed: 7, maxRounds: 1, policyA: scriptedPolicy([maneuver.name]) });
    const hit = log.events.find(event => event.kind === "attack" && event.actorId === actor.id);
    expect(hit).toMatchObject({ critical: true, assassinDice: { criticalImpact: { gained: 10, lost: 14 } } });
    const evidence = collectAbilityEvidence(log, [actor, target]).find(row => row.id === maneuver.id)?.observations;
    expect(evidence).toContainEqual(expect.objectContaining({ kind: "cost", detail: "critical-damage-lost" }));
    expect(evidence).not.toContainEqual(expect.objectContaining({ kind: "effect" }));
  });
});
