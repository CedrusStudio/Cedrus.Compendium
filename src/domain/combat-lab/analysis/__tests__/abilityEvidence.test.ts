import { describe, expect, it } from "vitest";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import type { CombatEvent, CombatLog } from "../../engine/CombatLog";
import { makeSnapshot } from "../../engine/__tests__/engineFixtures";
import { scriptedPolicy } from "../../engine/ai/policy";
import { runCombat } from "../../engine/runCombat";
import { designerExamples } from "../designer/examples";
import { collectAbilityEvidence } from "../abilityEvidence";

function log(...events: CombatEvent[]): CombatLog
{
  return { schemaVersion: 1, seed: 1, events };
}

function maneuver(id: string, effects: Effect[] = [], warrior?: ManeuverDefinition["warrior"], grade = 1): ManeuverDefinition
{
  return {
    id, name: "Shared name", grade, description: "", price: 1, tags: [], castTime: "Standardowa",
    cost: { castTime: "Standardowa" }, cooldown: 1, hardRequirements: [], effects, warrior,
  };
}

function attack(actorId = "a", targetId = "b"): Extract<CombatEvent, { kind: "attack" }>
{
  return {
    kind: "attack", actorId, targetId, raw: 6, reduced: 0, dealt: 6, critical: false,
    remainingHp: 34, resistance: 0, reduction: 0, immunityDice: 0,
  };
}

describe("ability event evidence", () =>
{
  it("finds the resolved pre-defense roll addition for both Designer examples", () =>
  {
    const [actor, target] = designerExamples();
    for (const move of actor.maneuvers)
    {
      const fight = runCombat(actor, target, { seed: 1, maxRounds: 1, policyA: scriptedPolicy([move.name]) });
      const evidence = collectAbilityEvidence(fight, [actor, target]);
      const row = evidence.find(item => item.id === move.id);
      const application = row?.observations.find(item => item.detail === "melee-addition");
      expect(application).toMatchObject({ kind: "effect" });
      expect(fight.events[application!.eventIndex]).toMatchObject({ kind: "attack", actorId: actor.id });
      expect(fight.events[application!.relatedEventIndex!]).toMatchObject({ kind: "buff", profileId: "roll:meleeDamage" });
      expect(evidence.find(item => item.id !== move.id)?.observations).toEqual([]);
    }
  });

  it("keeps declaration separate from zero, ambiguous or interruptible applications", () =>
  {
    const a = makeSnapshot("a", { maneuvers: [maneuver("plus", [{ type: "roll", modifier: "meleeDamage", grade: 3 }])] });
    const b = makeSnapshot("b", { maneuvers: [maneuver("plus")] });
    const use: CombatEvent = { kind: "maneuver", actorId: "a", targetId: "b", maneuverId: "plus", maneuverName: "Shared name" };
    const queued: CombatEvent = {
      kind: "buff", sourceId: "a", targetId: "a", profileId: "roll:meleeDamage", duration: 0, mode: "buff",
    };
    const evidence = collectAbilityEvidence(log(use, queued, { ...attack(), immunityDice: 1 }), [a, b]);
    expect(evidence[0]?.observations).toEqual([
      { eventIndex: 0, kind: "declared", detail: "maneuver" },
      { eventIndex: 1, relatedEventIndex: 0, kind: "limited", detail: "roll-queued" },
    ]);
    expect(evidence[1]?.observations).toEqual([]);
    const ambiguous = collectAbilityEvidence(log(use, queued, queued, attack()), [a, b]);
    expect(ambiguous[0]?.observations.some(item => item.kind === "effect")).toBe(false);
  });

  it("attributes a failed unarmed contest to its declaration and a blocking reaction to its own owner", () =>
  {
    const a = makeSnapshot("a", { maneuvers: [maneuver("fists", [], "relentlessBlows"), maneuver("zeal", [], "zeal")] });
    const b = makeSnapshot("b", { maneuvers: [maneuver("stop", [{ type: "control", control: "stun", duration: 1 }])] });
    const row = (id: string) => result.find(item => item.id === id)?.observations;
    const result = collectAbilityEvidence(log(
      { kind: "maneuver", actorId: "a", targetId: "b", maneuverId: "fists", maneuverName: "Shared name" },
      { kind: "contestedTest", sourceId: "a", targetId: "b", attackerResult: 1, defenderResult: 2, margin: -1,
        win: false, warriorContest: { kind: "relentlessBlows", modifier: 0, defense: "martialArt", damage: 0 } },
      attack(),
      { kind: "turnEnd", actorId: "a", round: 1 },
      { kind: "maneuver", actorId: "a", targetId: "b", maneuverId: "zeal", maneuverName: "Shared name" },
      { kind: "reaction", actorId: "b", targetId: "a", maneuverId: "stop", maneuverName: "Shared name" },
      { kind: "control", sourceId: "b", targetId: "a", control: "stun", duration: 1 },
      { kind: "turnEnd", actorId: "a", round: 2 },
    ), [a, b]);
    expect(row("fists")).toContainEqual({ eventIndex: 1, relatedEventIndex: 0, kind: "failed", detail: "warrior-contest" });
    expect(row("zeal")).toContainEqual({ eventIndex: 6, relatedEventIndex: 4, kind: "interrupted", detail: "reaction-interruption" });
    expect(row("stop")).toEqual([
      { eventIndex: 5, kind: "reactive", detail: "reaction" },
      { eventIndex: 6, relatedEventIndex: 5, kind: "effect", detail: "control" },
    ]);
  });

  it("does not attribute source-less receipts or shared names across action windows", () =>
  {
    const drain: Effect = { type: "resource", resource: "essence", delta: -1 };
    const a = makeSnapshot("a", { maneuvers: [maneuver("same", [drain]), maneuver("other", [drain], undefined, 2)] });
    const b = makeSnapshot("b", { maneuvers: [maneuver("same", [drain])] });
    const decision: CombatEvent = {
      kind: "decision", actorId: "a", targetId: "b", phase: "maneuver", policy: "scripted", hp: 40,
      immediate: false, instant: false, declined: true, unavailable: true, choice: "Brak dostępnego manewru",
      reason: "Pominięty krok · Shared name. Brak dostępnego manewru w tej fazie.",
    };
    const evidence = collectAbilityEvidence(log(
      decision,
      { kind: "maneuver", actorId: "a", targetId: "b", maneuverId: "same", maneuverName: "Shared name" },
      { kind: "reaction", actorId: "b", targetId: "a", maneuverId: "same", maneuverName: "Shared name" },
      { kind: "resource", targetId: "a", resource: "essence", delta: -1 },
    ), [a, b]);
    expect(evidence.map(row => row.observations.map(item => item.kind))).toEqual([["declared"], [], ["reactive"]]);
  });

  it("distinguishes slot ownership, runtime rank, lifecycle and defense contribution", () =>
  {
    const stance = { name: "Mode", baseGrade: 1, variantsByGrade: { 1: [], 2: [] } };
    const a = { ...makeSnapshot("a"), stance, state: stance };
    const b = { ...makeSnapshot("b"), stance };
    const evidence = collectAbilityEvidence(log(
      { kind: "modeLifecycle", actorId: "a", change: "entered", modeSource: { slot: "stance", name: "Mode", grade: 1 } },
      { kind: "modeLifecycle", actorId: "a", change: "suppressed", modeSource: { slot: "stance", name: "Mode", grade: 1 } },
      { kind: "buff", sourceId: "a", targetId: "b", profileId: "roll:meleeDamage", duration: 0, mode: "buff",
        modeSource: { slot: "state", name: "Mode", grade: 2, ownerId: "a" } },
      { ...attack(), defense: {
        spent: { parry: 1, dodge: 0, block: 0, armor: 0, unique: 0 }, resistance: 0, criticalReduction: 0,
        barrierLoss: 0, remainingBarrier: 0, modes: { parry: 1, resistance: 0, uniqueReduction: 0,
          contributions: [{ source: { slot: "stance", name: "Mode", grade: 2, ownerId: "b" }, values: { parry: 1 } }] },
      } },
    ), [a, b]);
    expect(evidence).toMatchObject([
      { combatantId: "a", kind: "stance", grade: 1, observations: [
        { eventIndex: 0, kind: "active", detail: "entered" },
        { eventIndex: 1, kind: "limited", detail: "suppressed" },
      ] },
      { combatantId: "a", kind: "state", observations: [{ eventIndex: 2, grade: 2, kind: "limited" }] },
      { combatantId: "b", kind: "stance", grade: 1,
        observations: [{ eventIndex: 3, grade: 2, kind: "capacity", detail: "defense-modifier" }] },
    ]);
  });

  it("assigns triggered perks to the wearer and retains trigger and consumption provenance", () =>
  {
    const a = { ...makeSnapshot("a"), riposte: 1, followUpStrike: 1 };
    const b = { ...makeSnapshot("b"), steelResistance: 2 };
    const trigger = { wearerId: "b", initiatorId: "a", rank: 2 };
    const riposte = { wearerId: "a", initiatorId: "b", rank: 1 };
    const result = collectAbilityEvidence(log(
      { kind: "contestedTest", sourceId: "a", targetId: "b", attackerResult: 1, defenderResult: 2, margin: -1,
        win: false, opponentPerk: { perk: "steelResistance", ...trigger } },
      { kind: "contestedTest", sourceId: "b", targetId: "a", attackerResult: 2, defenderResult: 1, margin: 1,
        win: true, opponentPerk: { perk: "riposte", ...riposte } },
      { ...attack(), steelResistance: { ...trigger, amount: 0 }, riposte: { ...riposte, amount: 1 }, followUpStrikePending: true },
      { kind: "turnEnd", actorId: "a", round: 1, expiredRiposte: [riposte] },
      { ...attack(), steelResistance: { wearerId: "a", initiatorId: "b", rank: 2, amount: 2 } },
    ), [a, b]);
    expect(result.find(row => row.name === "Stalowy Opór")).toMatchObject({ combatantId: "b", observations: [
      { eventIndex: 0, kind: "active", detail: "trigger" },
      { eventIndex: 2, relatedEventIndex: 0, kind: "limited", detail: "steel-consumed" },
    ] });
    expect(result.find(row => row.name === "Riposta")?.observations).toMatchObject([
      { eventIndex: 1, kind: "active", detail: "trigger" },
      { eventIndex: 2, relatedEventIndex: 1, kind: "effect", detail: "riposte-damage" },
    ]);
    expect(result.find(row => row.name === "Cios za ciosem")?.observations).toEqual([
      { eventIndex: 2, kind: "limited", detail: "follow-up-manual" },
    ]);
  });

  it("uses the mirror seats assigned by the engine for repeated snapshot IDs", () =>
  {
    const [actor] = designerExamples();
    const [selected] = actor.maneuvers;
    const fight = runCombat(actor, actor, { seed: 1, maxRounds: 1, policyA: scriptedPolicy([selected!.name]) });
    const result = collectAbilityEvidence(fight, [actor, actor]);
    const declarations = result.filter(row => row.observations.some(item => item.kind === "declared"));
    expect(declarations).toMatchObject([{ combatantId: actor.id + ":A", id: selected!.id }]);
    expect(result.some(row => row.combatantId === actor.id + ":B")).toBe(true);
  });

  it("groups repeated stance selections while retaining effective rank and choice per event", () =>
  {
    const stance = { name: "Wojmistrz", baseGrade: 1, variantsByGrade: { 1: [], 2: [] } };
    const actor = { ...makeSnapshot("a"), stance, stanceOptions: [
      { ...stance, baseGrade: 2, warlordChoice: "defense" as const },
      { ...stance, baseGrade: 2, warlordChoice: "attack" as const },
    ] };
    const source = { slot: "stance" as const, name: stance.name, ownerId: "a" };
    const modeSource = { ...source, grade: 2, choice: "defense" as const };
    const result = collectAbilityEvidence(log(
      { kind: "modeLifecycle", actorId: "a", modeSource: { ...source, grade: 1 }, change: "entered" },
      { kind: "modeLifecycle", actorId: "a", modeSource, change: "rankChanged" },
      { kind: "resource", targetId: "a", modeSource, resource: "action", delta: 1 },
      { kind: "buff", sourceId: "a", targetId: "a", modeSource, mode: "buff", duration: 1, profileId: "missing" },
      { kind: "stanceRank", actorId: "a", modeSource, delta: 1, duration: 2, starts: "nextRound", target: "stance" },
    ), [actor, makeSnapshot("b")]);
    expect(result).toMatchObject([{ family: true, observations: [
      { kind: "active", grade: 1 }, { kind: "active", grade: 2, choice: "defense" },
      { kind: "limited" }, { kind: "limited" }, { kind: "limited" },
    ] }]);
  });

  it("keeps Boxer Guard's defensive capacity, next attack cost and conditional perk distinct", () =>
  {
    const boxer = { ...maneuver("boxer", [], "boxerGuard"), castTime: "Natychmiastowa" as const };
    const a = { ...makeSnapshot("a", { maneuvers: [boxer] }), unarmedOffenseId: "a-off",
      defensiveMartialRank: 1, defensiveMartialMissing: true };
    const b = { ...makeSnapshot("b"), unarmedOffenseId: "b-off" };
    const result = collectAbilityEvidence(log(
      { kind: "reaction", actorId: "a", targetId: "b", maneuverId: "boxer", maneuverName: "Shared name", boxerParry: 5 },
      { ...attack("b", "a"), martialParry: 1 },
      { kind: "turnEnd", actorId: "b", round: 1 },
      { ...attack("a", "b"), boxerPenalty: 5 },
    ), [a, b]);
    expect(result).toMatchObject([
      { id: "boxer", observations: [
        { eventIndex: 0, kind: "reactive" },
        { eventIndex: 0, kind: "capacity", detail: "boxer-parry-capacity" },
        { eventIndex: 3, kind: "cost", detail: "guard-attack-cost", relatedEventIndex: 0 },
      ] },
      { combatantId: "a", name: "Defensywna walka wręcz", observations: [
        { eventIndex: 1, kind: "capacity", detail: "martial-parry-added" },
      ] },
    ]);
  });
});
