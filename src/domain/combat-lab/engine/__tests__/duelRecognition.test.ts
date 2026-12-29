import { describe, expect, it } from "vitest";
import { designerExamples } from "../../analysis/designer/examples";
import { exportStudy, replayStudy } from "../../analysis/designer/receipt";
import { runStudy } from "../../analysis/designer/study";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { canReplay } from "../../persistence/reproduceFight";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { duelRanks } from "../duelRules";
import { duelManeuver, maneuverOmission } from "../ruleCoverage";
import { makeSnapshot } from "./engineFixtures";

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

describe("M12 projection and replay boundary", () =>
{
  it("pins 27 ranks across 15 distinct families", () =>
  {
    expect(new Set(duelRanks.map(r => r.rule + r.grade)).size).toBe(27);
    expect(new Set(duelRanks.map(r => r.name)).size).toBe(15);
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
