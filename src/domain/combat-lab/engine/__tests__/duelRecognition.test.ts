import { describe, expect, it } from "vitest";
import { designerExamples } from "../../analysis/designer/examples";
import { exportStudy, replayStudy } from "../../analysis/designer/receipt";
import { runStudy } from "../../analysis/designer/study";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { canReplay } from "../../persistence/reproduceFight";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { isTrickRule, trickRanks } from "../trickRules";
import { duelRanks } from "../duelRules";
import { duelManeuver, maneuverOmission } from "../ruleCoverage";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { declaredThreat } from "../ai/declaredThreat";
import { reactionProjection } from "../ai/reactionProjection";
import { scriptedPolicy } from "../ai/policy";
import { createRuntime } from "../CombatState";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function definition(row: typeof duelRanks[number])
{
  const { name, grade, castTime, description, cooldown, tags, structuredRequirements, historicalReason } = row;
  return toManeuverDefinition({
    id: name + grade, name, grade, castTime, description, cooldown, price: 2, tags: [...tags],
    structuredRequirements: structuredRequirements && [...structuredRequirements],
    ...(historicalReason && { simulatable: false, unsupportedReason: historicalReason }),
  });
}

function saved(): SavedSimulationConfiguration
{
  return { a: makeSnapshot("A"), b: makeSnapshot("B"), seedStart: 0, count: 1, maxRounds: 2, rulesVersion: COMBAT_RULES_VERSION };
}

describe("M12 and M13 projection and replay boundary", () =>
{
  it("pins 27 original ranks and 15 additional ranks without overlap", () =>
  {
    expect(new Set(duelRanks.map(r => r.rule + r.grade)).size).toBe(42);
    expect(trickRanks).toHaveLength(15);
    expect(new Set(duelRanks.map(r => r.name)).size).toBe(24);
  });

  it.each(duelRanks)("projects only the reviewed $name $grade once for new snapshots", rank =>
  {
    const input = definition(rank);
    const copy = structuredClone(input);
    const projected = duelManeuver(input);
    expect(projected.warrior).toBe(rank.rule);
    expect(duelManeuver(projected)).toEqual(projected);
    expect(input).toEqual(copy);
    expect(duelManeuver(input, false, true).warrior).toBeUndefined();
    for (const patch of [
      { cooldown: 77 }, { description: input.description + " +1" }, { grade: 17 }, { tags: [] },
      { castTime: "Pełnorundowa" as const }, { cost: { ...input.cost, essence: 1 } }, { replaces: ["other"] },
      { structuredRequirements: [{ kind: "rankless" as const, text: "Nowe wymaganie" }] },
      { unsupportedReason: "Ręcznie" }, { simulatable: false, unsupportedReason: undefined }, { simulatable: true },
      { effects: [{ type: "heal" as const, amount: { amount: 0, grade: 0, bonus: 5 } }] },
    ])
    {
      const candidate = duelManeuver({ ...input, ...patch });
      expect(candidate.warrior).toBeUndefined();
      expect(maneuverOmission(candidate)).toBeTruthy();
    }
    const config = saved();
    config.a.maneuvers = [projected];
    expect(canReplay(config)).toBe(true);
    expect(canReplay({ ...config, rulesVersion: "duel-26" })).toBe(!isTrickRule(rank.rule));
    for (const rulesVersion of ["duel-24", "duel-25"])
    {
      expect(canReplay({ ...config, rulesVersion })).toBe(false);
      expect(canReplay({ ...config, rulesVersion, a: { ...config.a, maneuvers: [input] } })).toBe(true);
    }
    config.a.maneuvers = [{ ...projected, effects: [{ type: "heal", amount: { amount: 0, grade: 0, bonus: 1 } }] }];
    expect(canReplay(config)).toBe(false);
    config.a.maneuvers = [{ ...projected, structuredRequirements: [{ kind: "rankless", text: "other" }] }];
    expect(canReplay(config)).toBe(false);
    config.a.maneuvers = [{ ...projected, description: "other" }];
    expect(canReplay(config)).toBe(false);
  });

  it("preserves explicit holds even when disabled authored effects would normally be stripped", () =>
  {
    const input = definition(duelRanks.find(r => r.rule === "jager")!);
    const extra = toManeuverDefinition({ ...input, effects: [{ type: "heal", amount: { amount: 0, grade: 0, bonus: 1 } }] });
    expect(duelManeuver(extra)).toMatchObject({ simulatable: false, effects: [] });
  });

  it("preserves M13 choices on import and rejects invalid pools or fields in older rules", () =>
  {
    const [subject, opponent] = designerExamples();
    subject.assassinDice = { weapon: "leadingWeapon", sixthSensePool: "damageBonus", throatCutPool: "damageBonus" };
    subject.offenses[0].damageBonus = { amount: 1, grade: 2, bonus: 1, isPhantom: true };
    const study = runStudy({
      subject, opponent, source: "examples", policyA: "value", policyB: "balanced", seedStart: 1, count: 8, maxRounds: 10,
      change: { kind: "protection", delta: 1 },
    });
    const text = exportStudy({ study, note: "M13" });
    expect(exportStudy(replayStudy(text))).toEqual(text);
    expect(() => replayStudy(text.replace("duel-27", "duel-26"))).toThrow();
    const config = { ...saved(), a: subject };
    expect(canReplay(config)).toBe(true);
    expect(canReplay({ ...config, rulesVersion: "duel-26" })).toBe(false);
    for (const assassinDice of [{ weapon: "damageBonus" }, { sixthSensePool: "leadingWeapon" }, { unknown: true }])
      expect(canReplay(JSON.parse(JSON.stringify({ ...config, a: { ...subject, assassinDice } })))).toBe(false);
  });

  it("requires a real phantom die in the selected offense for Podrzynanie", () =>
  {
    const [source] = designerExamples();
    const item = duelManeuver(definition(trickRanks.find(r => r.rule === "throatCut")!));
    const pool = source.offenses[0].damageBonus;
    Object.assign(pool, { amount: 1, grade: 3 });
    expect(maneuverOmission(item, source)).toContain("widmowej");
    pool.isPhantom = true;
    expect(maneuverOmission(item, source)).toBeUndefined();
  });

  it("recalculates the phantom replacement when the defender projects extra immunity", () =>
  {
    const source = createRuntime(makeSnapshot("a", { offense: makeOffense("sword", 1, 4) }));
    const target = createRuntime(makeSnapshot("b", { defense: makeDefense("plain") }));
    const supplement = duelManeuver(definition(trickRanks.find(r => r.rule === "weakPoint")!));
    const threat = declaredThreat(source, target, "zwyczajne", { kind: "attack", action: { kind: "attack" }, supplement, last: true }, 5);
    const forecast = reactionProjection(target, source, { kind: "reaction", threat }, threat.expectedDamage);
    expect(forecast.projection(target).wound).toBe(5);
    expect(forecast.projection(target, true).wound).toBe(3);
  });

  it.each([0, 2])("credits only the incremental removal by Szósty Zmysł with immunity %i", immunity =>
  {
    const offense = makeOffense("sword", 1, 4);
    offense.damageBonus = { amount: 1, grade: 2, bonus: 0, isPhantom: false };
    const reaction = duelManeuver(definition(trickRanks.find(r => r.rule === "sixthSense")!));
    const a = makeSnapshot("a", { offense, initiativeValue: 30, maxHp: 120 });
    const b = makeSnapshot("b", { defense: makeDefense("plain", { immunity }), maneuvers: [reaction], maxHp: 120 });
    const log = runCombat(a, b, { seed: 39, maxRounds: 1, policyB: scriptedPolicy([reaction.name]) });
    const evidence = collectAbilityEvidence(log, [a, b]).find(entry => entry.id === reaction.id);
    expect(evidence?.observations.filter(o => o.detail === "sixth-sense-removal"))
      .toMatchObject([{ kind: immunity ? "limited" : "effect" }]);
  });

  it("pins per-rank choices and excludes new fields from old versions", () =>
  {
    const [subject, opponent] = designerExamples();
    subject.maneuvers = duelRanks.filter(r => r.grade === 1 && ["jager", "serialShot"].includes(r.rule))
      .map(row => duelManeuver(definition(row)));
    subject.attackKind = "rangedPhysical";
    subject.advancedShots = { jagerDieGrades: { 1: 5 }, serialShotDieGrades: { 1: 2 } };
    subject.deflectedWeapon = "leadingWeapon";
    const study = runStudy({
      subject, opponent, source: "examples", policyA: "balanced", policyB: "balanced", seedStart: 1, count: 8, maxRounds: 10,
      change: { kind: "protection", delta: 1 },
    });
    const text = exportStudy({ study, note: "M12" });
    expect(exportStudy(replayStudy(text))).toEqual(text);
    const changed = JSON.parse(text);
    changed.rulesVersion = "duel-25";
    expect(() => replayStudy(JSON.stringify(changed))).toThrow();
    const config = saved();
    for (const extra of [{ advancedShots: subject.advancedShots }, { deflectedWeapon: "leadingWeapon" as const }])
      expect(canReplay({ ...config, rulesVersion: "duel-25", a: { ...config.a, ...extra } })).toBe(false);
    for (const advancedShots of [{ jagerDieGrades: { 2: 11 } }, { serialShotDieGrades: { 1: 3 } }, { jagerDieGrades: { 1: 1.5 } }])
      expect(canReplay({ ...config, a: { ...config.a, advancedShots } })).toBe(false);
  });
});
