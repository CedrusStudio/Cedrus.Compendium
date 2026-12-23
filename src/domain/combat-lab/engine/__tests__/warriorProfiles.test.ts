import { describe, expect, it } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { canReplay, reproduceFight } from "../../persistence/reproduceFight";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { describeEvent } from "../../replay/describeEvent";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { declaredThreat } from "../ai/declaredThreat";
import { warriorDetails } from "../../replay/warriorDetails";
import { declareAttributeBlow } from "../attributeBlows";
import { availableReactiveManeuvers } from "../actionEconomy";
import { createRuntime, activeBuffProfiles } from "../CombatState";
import { profileRanks } from "../profileRanks";
import { duelManeuver } from "../ruleCoverage";
import { makeSnapshot, makeOffense, makeDefense } from "./engineFixtures";

const stat = { grade: 4, value: 4, bonus: 1, testBonus: 7 };
function original(r: typeof profileRanks[number])
{
  return toManeuverDefinition({
    id: r.rule + r.grade, name: r.name, grade: r.grade, castTime: r.castTime, cooldown: r.cooldown,
    price: 4, tags: [...r.tags!], description: r.original, structuredRequirements: [...r.structuredRequirements!],
  });
}

function example(marker: string, grade = 1): SavedSimulationConfiguration
{
  const rank = profileRanks.find(r => r.rule === marker && r.grade === grade)!;
  const m = duelManeuver(original(rank));
  const shot = m.tags.includes("dystans");
  const reaction = m.castTime === "Natychmiastowa";
  const a = makeSnapshot("A", {
    maxHp: 500, initiativeValue: reaction ? 0 : 20, maneuvers: [m], offense: makeOffense("first", 2, 4),
    attributes: { fortitude: stat, fencing: stat }, characteristics: { strength: stat, dexterity: stat },
    attackKind: shot ? "rangedPhysical" : "melee", precisionValue: 20,
  });
  if (marker === "professionalStrike") a.unarmedOffenseId = "first";
  const b = makeSnapshot("B", { maxHp: 500, initiativeValue: reaction ? 20 : 0 });
  return { a, b, rulesVersion: COMBAT_RULES_VERSION, count: 1, maxRounds: 1, seedStart: 101,
    policyA: { name: "scripted", sequence: [rank.name] } };
}

describe("duel-18 reviewed projections", () =>
{
  it.each(profileRanks)("binds $name $grade to its reviewed context and replay boundary", r => {
    const raw = original(r);
    for (const description of [r.original, r.editorial!, r.proposal])
      expect(duelManeuver({ ...raw, description })).toMatchObject({ warrior: r.rule, description: r.proposal });
    expect(duelManeuver({ ...raw, cooldown: 91 }).warrior).toBeUndefined();
    expect(duelManeuver({ ...raw, description: raw.description + " +1" }).warrior).toBeUndefined();
    expect(duelManeuver({ ...raw, tags: [] }).warrior).toBeUndefined();
    expect(duelManeuver({ ...raw, simulatable: false }).warrior).toBeUndefined();
    expect(duelManeuver(raw, false, true).warrior).toBeUndefined();
    const config = example(r.rule, r.grade);
    const replay = JSON.parse(JSON.stringify(config));
    expect(canReplay({ ...config, rulesVersion: "duel-17" })).toBe(false);
    const log = reproduceFight(config, 101);
    expect(reproduceFight(replay, 101)).toEqual(log);
    expect(log.events.some(e => (e.kind === "maneuver" || e.kind === "reaction") && e.maneuverId === raw.id)).toBe(true);
    expect(log.events.some(e => !!warriorDetails(e))).toBe(true);
  });

  it.each([["pressureBlow", 5, -3], ["rawStrength", 1, 1], ["hawkStrike", 4, 0]] as const)(
    "resolves %s on one hit and changes the shared pool once", (marker, damage, reduction) => {
      const config = example(marker);
      const events = reproduceFight(config, 101).events;
      expect(events.find(e => e.kind === "maneuver")).toMatchObject({ reductionChange: reduction });
      const attacks = events.filter(e => e.kind === "attack" && e.actorId === "A");
      expect(attacks).toHaveLength(1);
      expect(attacks[0]).toMatchObject({ attributeHit: { kind: marker, damage, reduction } });
      const runtime = createRuntime(config.a);
      declareAttributeBlow(runtime, config.a.maneuvers[0].warrior);
      expect(activeBuffProfiles(runtime).map(p => p.defense.bonus)).toEqual(reduction ? [reduction] : []);
    },
  );

  it("uses signed thirds and refuses a nonpositive strength parry", () => {
    const actor = createRuntime(example("powerParry").a);
    actor.snapshot.skills.characteristics.strength = { ...stat, value: 0, bonus: -1 };
    expect(availableReactiveManeuvers(actor, "shot")).toHaveLength(0);
    expect(declareAttributeBlow(actor, "rawStrength")).toMatchObject({ damage: -1, reduction: -1 });
    actor.snapshot.skills.characteristics.strength = { ...stat, value: 1, bonus: 0 };
    expect(declareAttributeBlow(actor, "rawStrength")).toMatchObject({ damage: 0, reduction: 0 });
  });

  it.each(["powerParry", "awareness"])("applies %s on the triggering hit and expires at end of round", marker => {
    const config = example(marker);
    config.a.defenses = [makeDefense("A-def")];
    config.b.offenses = [makeOffense("B-off", 2, 4, 9)];
    const events = reproduceFight({ ...config, maxRounds: 2 }, 101).events;
    const hits = events.filter(e => e.kind === "attack").filter(e => e.targetId === "A");
    expect(hits[0]).toMatchObject(marker === "awareness" ? { immunityDice: 1 } : { reduction: 5 });
    expect(hits[1]).toMatchObject({ immunityDice: 0, reduction: 0 });
  });

  it("keeps a shot with no surviving weapon dice separate from applied crit changes", () => {
    const config = example("criticalArrow");
    config.b.defenses[0].immunity = 9;
    const log = reproduceFight(config, 101);
    const trace = collectAbilityEvidence(log, [config.a, config.b]).find(row => row.id === config.a.maneuvers[0].id);
    expect(trace?.observations.map(o => o.kind)).toContain("limited");
    expect(trace?.observations.map(o => o.kind)).not.toContain("effect");
  });

  it("prices the publicly declared bonus without rolling ahead", () => {
    const { a, b } = example("pressureBlow");
    const attack = { kind: "attack", action: { kind: "attack" }, last: true } as const;
    const incoming = (supplement?: typeof a.maneuvers[number]) =>
      declaredThreat(createRuntime(a), createRuntime(b), "zwyczajne", { ...attack, supplement }, 5).expectedDamage;
    expect(incoming(a.maneuvers[0]) - incoming()).toBe(5);
  });

  it.each([30, -30])("waits one own turn even after a miss at precision %i", precision => {
    const config = example("preciseShot");
    config.a.precision.value = precision;
    config.a.reloadAfterShot = true;
    config.maxRounds = 5;
    expect(canReplay({ ...config, rulesVersion: "duel-17", a: { ...config.a, maneuvers: [] } })).toBe(false);
    const events = reproduceFight(config, 101).events;
    let round = 0;
    const fired: number[] = [];
    for (const event of events)
    {
      if (event.kind === "roundStart") round = event.round;
      if (event.kind === "rangedAttack") fired.push(round);
      if (event.kind === "maneuver") expect(round % 2).toBe(1);
    }
    expect(fired).toEqual([1, 3, 5]);
    expect(events.map(e => describeEvent(e, id => id))).toContain("A nie wykonuje strzału (przeładowanie)");
    expect(events.filter(e => e.kind === "pass" && e.reason === "przerwa po strzale")).toHaveLength(2);
  });
});
