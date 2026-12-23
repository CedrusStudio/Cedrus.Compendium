import { describe, expect, it } from "vitest";
import { abilitySeries } from "../abilitySeries";
import { designerExamples } from "../designer/examples";
import { runStudy } from "../designer/study";
import { exportStudy, replayStudy } from "../designer/receipt";
import { reproducePairedFight } from "../designer/pairedComparison";
import { runCombat } from "../../engine/runCombat";
import { scriptedPolicy } from "../../engine/ai/policy";
import { collectAbilityEvidence } from "../abilityEvidence";

describe("ability series", () =>
{
  it("counts fights separately from declarations and preserves silent ranks and exact IDs", () =>
  {
    const [a, b] = designerExamples();
    const [first, second] = a.maneuvers;
    const series = abilitySeries(a, b);
    const fight = runCombat(a, b, { seed: 1, maxRounds: 8, policyA: scriptedPolicy([first.name]) });
    const uses = fight.events.filter(e => e.kind === "maneuver" && e.maneuverId === first.id);
    expect(uses.length).toBeGreaterThan(0);
    series.add(fight);
    series.add({ schemaVersion: 1, seed: 2, events: [uses[0], uses[0]] });
    const rows = series.rows();
    expect(rows.find(row => row.id === first.id)).toMatchObject({
      declarations: uses.length + 2, declaredFights: 2, effectFights: 1, sample: { seed: 1, kind: "effect" },
    });
    const unused = abilitySeries(a, b);
    unused.add({ schemaVersion: 1, seed: 2, events: [uses[0]] });
    const silent = unused.rows().find(row => row.id === second.id);
    expect(silent).toMatchObject({ declarations: 0, effectFights: 0 });
    expect(silent?.sample).toBeUndefined();
  });

  it("recalculates the pointer from the same arm even when both fights were identical", () =>
  {
    const [subject, opponent] = designerExamples();
    const study = runStudy({
      subject, opponent, count: 6, seedStart: 0, maxRounds: 8, source: "examples",
      policyA: "balanced", policyB: "balanced", change: { kind: "damage", delta: 0 },
    });
    const text = exportStudy({ study, note: "" });
    expect(text).not.toContain('"evidence"');
    expect(replayStudy(text).study.evidence).toEqual(study.evidence);
    const { baseline, variant, evidence } = study;
    expect(evidence.baseline).toEqual(evidence.variant);
    const entry = evidence.variant.find(row => row.effectFights > 0)!;
    const { seed, eventIndex } = entry.sample!;
    const pair = reproducePairedFight(baseline, variant, seed);
    expect(pair.difference).toBeNull();
    const row = collectAbilityEvidence(pair.variant, [variant.a, variant.b]).find(row => row.id === entry.id);
    expect(row?.observations).toContainEqual(expect.objectContaining({ eventIndex, kind: "effect" }));
  });
});
