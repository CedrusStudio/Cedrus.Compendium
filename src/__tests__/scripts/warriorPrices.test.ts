import { describe, expect, it } from "vitest";
import { designerExamples } from "@/domain/combat-lab/analysis/designer/examples";
import { runStudy } from "@/domain/combat-lab/analysis/designer/study";
import { exportStudy, replayStudy } from "@/domain/combat-lab/analysis/designer/receipt";
import { estimate, measureArm, reviewGates, type Arm, type Context } from "../../../scripts/warrior-balance/measure";

const [subject, opponent] = designerExamples();
const [first, second] = subject.maneuvers;
const study = runStudy({
  subject, opponent, source: "roster", policyA: "aggressive", policyB: "balanced",
  change: { kind: "maneuvers", firstId: first.id, secondId: second.id },
  seedStart: 180001, count: 32, maxRounds: 8,
});
const a = measureArm(study.baseline, "A", first.id);
const b = measureArm(study.baseline, "B", first.id);
const scripted = (winsBySeed: string): Arm => ({ ...a, winsBySeed, usedFights: 1 });
function context(seat: "A" | "B", win = "1100", lose = "0000"): Context
{
  return { seat, rival: 2, policy: "balanced", first: scripted(win), second: scripted(lose), neither: scripted("0000") };
}

describe("W18 fixed price panel", () =>
{
  it("reconciles all three arms and keeps the subject, its policy and its evidence on seat reversal", () =>
  {
    const replay = replayStudy(exportStudy({ study, note: "" })).study;
    expect(a.outcomes).toEqual(replay.comparison.baseline.outcomes);
    expect(a.hpLost).toEqual(replay.comparison.baseline.hpLost.A);
    expect(a.lostTurns).toEqual(replay.comparison.baseline.lostTurns.A);
    expect(a.winsBySeed).toBe(replay.comparison.pairs.map(row => Number(row.baseline.outcome === "eliminationWin")).join(""));
    expect(a.trace.effect).toBe(replay.evidence.baseline.find(row => row.id === first.id)?.effectFights);
    expect(b.outcomes.eliminationWin).toBe(replay.reversed.baselineWins);
    expect(b.uses).toBeGreaterThan(0);
    expect(measureArm(study.variant, "B", second.id).outcomes.eliminationWin).toBe(replay.reversed.variantWins);
    expect(measureArm(study.control!.configuration, "A").outcomes.eliminationWin).toBe(replay.controlWins);
    expect(measureArm(study.control!.configuration, "B").outcomes.eliminationWin).toBe(replay.reversed.controlWins);
    expect(() => measureArm(study.baseline, "A", second.id)).toThrow("Missing focal rank");
  });

  it("groups shared seeds before estimating error and counts swings in both directions", () =>
  {
    const result = estimate([context("A", "1100", "0110"), context("B", "1100", "0110")], 0);
    expect(result.gap).toMatchObject({ pp: 0, gained: 2, lost: 2 });
    expect(result.gap.se).toBeCloseTo(100 * Math.sqrt(2 / 12));
    expect(result.first.perUnit).toBeNull();
    expect(result.fightsPerArm).toBe(8);
    const opposite = estimate([context("A", "1111"), context("B", "0000", "1111")], 2);
    expect(opposite.gap.se).toBe(0);
    expect(opposite.first.perUnit).toBe(25);
    expect(reviewGates(result, opposite)).toContain("seats");
  });

  it("requires the same leader, actual use, confirmation and a gain over neither", () =>
  {
    const strong = estimate([context("A", "1111"), context("B", "1111")], 2);
    expect(reviewGates(strong)).toEqual(["screen-only"]);
    expect(reviewGates(strong, strong)).toEqual([]);
    const flipped = estimate([context("A", "0000", "1111")], 2);
    expect(reviewGates(strong, flipped)).toContain("threshold");
    const noGain = context("A", "1111");
    noGain.neither = scripted("1111");
    noGain.second.usedFights = 0;
    expect(reviewGates(strong, estimate([noGain], 2))).toEqual(["no-use", "control"]);
    expect(() => estimate([context("A"), context("A")], 2)).toThrow("Duplicate");
    expect(() => estimate([context("A", "111")], 2)).toThrow("Missing outcome");
    expect(() => estimate([context("A", "1x00")], 2)).toThrow("Missing outcome");
  });
});
