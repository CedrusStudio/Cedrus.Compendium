import { describe, expect, it, vi } from "vitest";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { buildReplayFrames } from "../../replay/buildReplayFrames";
import { basicAttackPolicy, scriptedPolicy, valuePolicy } from "../ai/policy";
import { applyBansheeCry, applyFoulBreath, expectedBestiarySaveDamage } from "../bestiarySaves";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime } from "../CombatState";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function maneuver(name: string, castTime: ManeuverDefinition["castTime"], effects: Effect[] = []): ManeuverDefinition
{
  return { id: name, name, castTime, effects, cooldown: 0, cost: { castTime }, grade: 1,
    tags: [], hardRequirements: [], description: "", price: 1 };
}

const cry = { ...maneuver("Krzyk Banshiee I", "Natychmiastowa"), warrior: "bansheeCry", cooldown: 4 } satisfies ManeuverDefinition;
const breath = { ...maneuver("Plugawy Oddech II", "Standardowa"), warrior: "foulBreath", grade: 2, cooldown: 8 } satisfies ManeuverDefinition;
const stat = (value: number, bonus = 0, testBonus = 0) => ({ grade: 1, value, bonus, testBonus });
const zeroOffense = makeOffense("zero", 0, 0);
const strongDefense = { protection: 30, parry: 30, block: 30, dodge: 30, bonus: 30, resistance: 30 };

function roller(...draws: number[])
{
  return vi.fn(() => {
    const draw = draws.shift();
    if (draw === undefined) throw new Error("Unexpected die roll");
    return draw;
  });
}

describe("bestiary saving throws", () =>
{
  it("rolls two independent k4 on a Will result of 6, applying one lethal source through both barriers", () =>
  {
    const actor = createRuntime(makeSnapshot("Banshee"));
    const target = createRuntime(makeSnapshot("target", { barrier: 8, maxHp: 40,
      attributes: { willpower: stat(3, 1, 1) }, defense: makeDefense("d", strongDefense) }));
    target.temporaryBarrier = 3;
    target.barrier += target.temporaryBarrier;
    const defenseBefore = { ...target.defenseSpent };
    const random = roller(0, 0.25, 0.99);
    const log = new CombatLogBuilder(0);
    applyBansheeCry(actor, target, cry, random, log);
    expect(random).toHaveBeenCalledTimes(3);
    expect(target.defenseSpent).toEqual(defenseBefore);
    expect(target).toMatchObject({ currentHp: 34, barrier: 11, temporaryBarrier: 3 });
    const frames = buildReplayFrames(log.finish("timeout", null, 1));
    expect(frames.slice(0, 2).map(frame => frame.event)).toMatchObject([
      { kind: "saveTest", roll: 6, st: 8, failed: true, failMargin: 2,
        bestiarySave: { maneuverId: cry.id, skill: "willpower", grade: 1, value: 5 } },
      { kind: "damage", amount: 6, damageType: "śmiertelne", defense: { barrierLoss: 0 },
        bestiarySave: { maneuverId: cry.id, damageRolls: { grade: 2, faces: [2, 4] } } },
    ]);
    expect(frames[0]?.label).toContain("Wola");
    expect(frames[1]?.label).toContain("2k4: 2 + 4");
    expect(expectedBestiarySaveDamage(target, "bansheeCry", 1)).toBe(3.75);
  });

  it("meets the Will threshold on a tie without rolling damage", () =>
  {
    const actor = createRuntime(makeSnapshot("Banshee"));
    const target = createRuntime(makeSnapshot("target", { attributes: { willpower: stat(7) } }));
    const random = roller(0);
    const log = new CombatLogBuilder(0);
    applyBansheeCry(actor, target, cry, random, log);
    expect(random).toHaveBeenCalledTimes(1);
    expect(log.finish("timeout", null, 1).events).toMatchObject([
      { kind: "saveTest", roll: 8, st: 8, failMargin: 0, failed: false }, { kind: "combatEnd" },
    ]);
  });

  it.each([[1, 12], [2, 14], [3, 16], [4, 18]])("tests Endurance for rank %i against ST %i", (grade, st) =>
  {
    const actor = createRuntime(makeSnapshot("Plugawiec"));
    const target = createRuntime(makeSnapshot("target", { barrier: 3, maxHp: 40,
      attributes: { fortitude: stat(st - 6) }, defense: makeDefense("d", strongDefense) }));
    const defenseBefore = { ...target.defenseSpent };
    const random = roller(0);
    const log = new CombatLogBuilder(0);
    applyFoulBreath(actor, target, { ...breath, grade }, random, log);
    expect(random).toHaveBeenCalledTimes(1);
    expect(target.defenseSpent).toEqual(defenseBefore);
    expect(target).toMatchObject({ currentHp: 38, barrier: 0 });
    expect(log.finish("timeout", null, 1).events).toMatchObject([
      { kind: "saveTest", st, roll: st - 5, failMargin: 5, failed: true },
      { kind: "damage", damageType: "nieuchronne", amount: 5, defense: { barrierLoss: 3 } }, { kind: "combatEnd" },
    ]);
  });

  it("offers a proactive cry alongside the standard maneuver and permits a counter without a reaction chain", () =>
  {
    const strike = maneuver("Dodatek", "Standardowa", [{ type: "roll", modifier: "meleeDamage", bonus: 1 }]);
    const lateCounter = maneuver("Kontra", "Nadnatychmiastowa",
      [{ type: "damage", damageType: "śmiertelne", damage: { amount: 0, grade: 0, bonus: 1 } }]);
    const a = makeSnapshot("A", { initiativeValue: 30, maneuvers: [strike, cry, lateCounter], offense: zeroOffense, maxHp: 100 });
    const b = makeSnapshot("B", { maneuvers: [cry], offense: zeroOffense, maxHp: 100 });
    const log = runCombat(a, b, { seed: 1, maxRounds: 1,
      policyA: scriptedPolicy([strike.name, cry.name, lateCounter.name]), policyB: scriptedPolicy([cry.name]) });
    const aHitIndex = log.events.findIndex(e => e.kind === "attack" && e.actorId === "A");
    expect(aHitIndex).toBeGreaterThan(0);
    expect(log.events.slice(0, aHitIndex).filter(e => e.kind === "maneuver" || e.kind === "reaction" || e.kind === "saveTest"))
      .toMatchObject([
        { kind: "maneuver", actorId: "A", maneuverId: strike.id },
        { kind: "maneuver", actorId: "A", maneuverId: cry.id },
        { kind: "reaction", actorId: "B", maneuverId: cry.id },
        { kind: "saveTest", sourceId: "B" }, { kind: "saveTest", sourceId: "A" },
      ]);
    expect(collectAbilityEvidence(log, [a, b]).filter(row => row.id === cry.id).map(row => row.observations.map(o => o.kind)))
      .toEqual([["declared", "active", "effect"], ["reactive", "active", "effect", "limited"]]);
  });

  it("cancels the proactive save and attack when the cry provokes a stun", () =>
  {
    const stun = maneuver("Kontra", "Natychmiastowa", [{ type: "control", control: "stun", duration: 1 }]);
    const a = makeSnapshot("A", { initiativeValue: 30, maneuvers: [cry] });
    const b = makeSnapshot("B", { maneuvers: [stun] });
    const events = runCombat(a, b, { seed: 1, maxRounds: 1, policyA: scriptedPolicy([cry.name]), policyB: scriptedPolicy([stun.name]) }).events;
    expect(events).toContainEqual(expect.objectContaining({ kind: "reaction", maneuverId: stun.id }));
    expect(events).not.toContainEqual(expect.objectContaining({ kind: "saveTest", sourceId: "A" }));
    expect(events).not.toContainEqual(expect.objectContaining({ kind: "attack", actorId: "A" }));
  });

  it("links a canceled proactive cry to the exact status event from its counter", () =>
  {
    const stagger = maneuver("Kontra", "Natychmiastowa", [{ type: "status", status: "stagger", duration: 1 }]);
    const a = makeSnapshot("A", { initiativeValue: 30, offense: zeroOffense, maneuvers: [cry] });
    const b = makeSnapshot("B", { offense: zeroOffense, maneuvers: [stagger] });
    const log = runCombat(a, b, { seed: 1, maxRounds: 1,
      policyA: scriptedPolicy([cry.name]), policyB: scriptedPolicy([stagger.name]) });
    const declaration = log.events.findIndex(e => e.kind === "maneuver" && e.maneuverId === cry.id);
    const cause = log.events.findIndex(e => e.kind === "statusApplied" && e.status === "stagger" && e.targetId === "A");
    expect(declaration).toBeGreaterThan(0);
    expect(cause).toBeGreaterThan(declaration);
    expect(log.events).not.toContainEqual(expect.objectContaining({ kind: "saveTest", sourceId: "A" }));
    expect(log.events).toContainEqual(expect.objectContaining({ kind: "attack", actorId: "A", staggered: true }));
    expect(collectAbilityEvidence(log, [a, b]).find(row => row.id === cry.id)?.observations).toMatchObject([
      { kind: "declared", eventIndex: declaration },
      { kind: "interrupted", eventIndex: cause, relatedEventIndex: declaration },
    ]);
  });

  it("attributes lethal reactive damage to the cry and stops the triggering hit", () =>
  {
    const a = makeSnapshot("A", { initiativeValue: 30, maxHp: 1, barrier: 30, attributes: { willpower: stat(0) } });
    const b = makeSnapshot("B", { maneuvers: [cry] });
    const events = runCombat(a, b, { seed: 1, maxRounds: 1, policyA: basicAttackPolicy, policyB: scriptedPolicy([cry.name]) }).events;
    expect(events).not.toContainEqual(expect.objectContaining({ kind: "attack", actorId: "A" }));
    const index = events.findIndex(e => e.kind === "damage" && e.bestiarySave?.marker === "bansheeCry");
    expect(index).toBeGreaterThan(0);
    expect(events.at(-1)).toMatchObject({ winnerId: "B", reason: "knockout", eliminations: [{ targetId: "A", causeEventIndex: index }] });
  });

  it("shares the cry's four-round cooldown across reactive and proactive use", () =>
  {
    const a = makeSnapshot("A", { initiativeValue: 30, offense: zeroOffense, maxHp: 100 });
    const b = makeSnapshot("B", { offense: zeroOffense, maneuvers: [cry] });
    const events = runCombat(a, b, { seed: 1, maxRounds: 5, policyB: scriptedPolicy([cry.name]) }).events;
    let round = 0;
    const uses = [];
    for (const event of events)
    {
      if (event.kind === "roundStart") round = event.round;
      if ((event.kind === "maneuver" || event.kind === "reaction") && event.maneuverId === cry.id)
        uses.push({ round, kind: event.kind });
    }
    expect(uses).toEqual([{ round: 1, kind: "reaction" }, { round: 5, kind: "reaction" }]);
  });

  it("values a vulnerable target and passes when the target will always meet the Will threshold", () =>
  {
    const a = makeSnapshot("A", { initiativeValue: 30, offense: zeroOffense, maneuvers: [cry] });
    const options = { seed: 1, maxRounds: 1, policyA: valuePolicy, policyB: basicAttackPolicy };
    const attacks = (willpower: number) => runCombat(a, makeSnapshot("B", {
      offense: zeroOffense, attributes: { willpower: stat(willpower) },
    }), options).events;
    expect(attacks(0)).toContainEqual(expect.objectContaining({ kind: "maneuver", maneuverId: cry.id }));
    expect(attacks(7)).not.toContainEqual(expect.objectContaining({ kind: "maneuver", maneuverId: cry.id }));
  });

  it.each(["melee", "rangedPhysical"] as const)("tests breath after the %s hit even if it dealt zero damage", attackKind =>
  {
    const a = makeSnapshot("A", { attackKind, precisionValue: 30, initiativeValue: 30, offense: zeroOffense, maneuvers: [breath] });
    const response = maneuver("Odpowiedź", "Natychmiastowa", [{ type: "damage", damageType: "śmiertelne", damage: { amount: 0, grade: 0, bonus: 1 } }]);
    const b = makeSnapshot("B", { barrier: 3, offense: zeroOffense, maneuvers: [response], attributes: { fortitude: stat(8) } });
    const policyB = { ...basicAttackPolicy, chooseAction: vi.fn(basicAttackPolicy.chooseAction) };
    const log = runCombat(a, b, { seed: 1, maxRounds: 1, policyA: scriptedPolicy([breath.name]), policyB });
    const index = log.events.findIndex(e => (e.kind === "attack" || e.kind === "rangedAttack") && e.actorId === "A");
    expect(log.events.slice(index, index + 3)).toMatchObject([
      { kind: attackKind === "melee" ? "attack" : "rangedAttack", dealt: 0 },
      { kind: "saveTest", bestiarySave: { maneuverId: breath.id } },
      { kind: "damage", damageType: "nieuchronne", defense: { barrierLoss: 3 } },
    ]);
    expect(policyB.chooseAction).toHaveBeenCalledTimes(1);
    expect(log.events.filter(e => e.kind === "reaction")).toHaveLength(0);
    expect(collectAbilityEvidence(log, [a, b]).find(row => row.id === breath.id)?.observations.map(o => o.kind))
      .toEqual(["declared", "active", "effect"]);
  });

  it("does not test breath when the physical shot misses or when the Endurance result equals ST", () =>
  {
    const a = makeSnapshot("A", { attackKind: "rangedPhysical", initiativeValue: 30, offense: zeroOffense, maneuvers: [breath] });
    const b = makeSnapshot("B", { offense: zeroOffense });
    const events = runCombat(a, b, { seed: 1, distanceST: 100, maxRounds: 1, policyA: scriptedPolicy([breath.name]) }).events;
    expect(events).toContainEqual(expect.objectContaining({ kind: "rangedAttack", actorId: "A", hit: false }));
    expect(events).not.toContainEqual(expect.objectContaining({ kind: "saveTest" }));
    const log = new CombatLogBuilder(0);
    applyFoulBreath(createRuntime(a), createRuntime(makeSnapshot("target", { attributes: { fortitude: stat(13) } })), breath, roller(0), log);
    expect(log.finish("timeout", null, 1).events).toMatchObject([
      { kind: "saveTest", roll: 14, st: 14, failed: false }, { kind: "combatEnd" },
    ]);
  });

  it.each(["melee", "rangedPhysical"] as const)("links interrupted breath to stagger before the %s attack", attackKind =>
  {
    const stagger = maneuver("Kontra", "Natychmiastowa", [{ type: "status", status: "stagger", duration: 1 }]);
    const a = makeSnapshot("A", { attackKind, initiativeValue: 30, offense: zeroOffense, maneuvers: [breath] });
    const b = makeSnapshot("B", { offense: zeroOffense, maneuvers: [stagger] });
    const log = runCombat(a, b, { seed: 1, maxRounds: 1, distanceST: 100,
      policyA: scriptedPolicy([breath.name]), policyB: scriptedPolicy([stagger.name]) });
    const declaration = log.events.findIndex(event => event.kind === "maneuver" && event.maneuverId === breath.id);
    const interruption = log.events.findIndex(event => event.kind === "statusApplied" && event.status === "stagger");
    expect(declaration).toBeGreaterThan(0);
    expect(interruption).toBeGreaterThan(declaration);
    expect(log.events).toContainEqual(expect.objectContaining(attackKind === "melee"
      ? { kind: "attack", actorId: "A", staggered: true }
      : { kind: "rangedAttack", actorId: "A", hit: false, staggered: true }));
    expect(log.events).not.toContainEqual(expect.objectContaining({ kind: "saveTest" }));
    expect(collectAbilityEvidence(log, [a, b]).find(row => row.id === breath.id)?.observations).toMatchObject([
      { kind: "declared", eventIndex: declaration },
      { kind: "interrupted", eventIndex: interruption, relatedEventIndex: declaration, detail: "bestiary-save-interrupted" },
    ]);
  });

  it.each(["melee", "rangedPhysical"] as const)("skips breath when the %s hit itself eliminates its target", attackKind =>
  {
    const offense = { ...zeroOffense, damageBonus: { ...zeroOffense.damageBonus, bonus: 5 } };
    const a = makeSnapshot("A", { attackKind, precisionValue: 30, initiativeValue: 30, offense, maneuvers: [breath] });
    const b = makeSnapshot("B", { maxHp: 5, offense: zeroOffense, attributes: { fortitude: stat(0) } });
    const log = runCombat(a, b, { seed: 1, maxRounds: 1, policyA: scriptedPolicy([breath.name]) });
    const hit = log.events.findIndex(e => e.kind === (attackKind === "melee" ? "attack" : "rangedAttack"));
    expect(log.events[hit]).toMatchObject({ remainingHp: 0 });
    expect(log.events).not.toContainEqual(expect.objectContaining({ kind: "saveTest" }));
    expect(log.events.at(-1)).toMatchObject({ eliminations: [{ targetId: "B", causeEventIndex: hit }] });
    expect(collectAbilityEvidence(log, [a, b]).find(row => row.id === breath.id)?.observations).toMatchObject([
      { kind: "declared" }, { kind: "limited", eventIndex: hit, detail: "bestiary-save-eliminated" },
    ]);
  });

  it("tests breath at zero HP if Determination keeps the target fighting", () =>
  {
    const offense = { ...zeroOffense, damageBonus: { ...zeroOffense.damageBonus, bonus: 5 } };
    const a = makeSnapshot("A", { offense, initiativeValue: 30, maneuvers: [breath] });
    const b = makeSnapshot("B", { maxHp: 5, lethalHealth: 2, lethalRounds: 1, attributes: { fortitude: stat(0) } });
    const events = runCombat(a, b, { seed: 1, maxRounds: 1, policyA: scriptedPolicy([breath.name]) }).events;
    const hit = events.findIndex(e => e.kind === "attack");
    expect(events.slice(hit, hit + 3)).toMatchObject([
      { kind: "attack", remainingHp: 0 }, { kind: "saveTest", failed: true },
      { kind: "damage", bestiarySave: { maneuverId: breath.id } },
    ]);
    expect(events.at(-1)).toMatchObject({ eliminations: [{ targetId: "B", causeEventIndex: hit + 2 }] });
  });
});
