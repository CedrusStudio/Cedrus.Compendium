import { describe, expect, it } from "vitest";
import { designerExamples } from "./examples";
import { type DesignerInput, prepareStudy, priceEffect, runStudy } from "./study";
import { exportStudy, replayStudy } from "./receipt";
import { reproducePairedFight, comparePairedFights } from "./pairedComparison";
import { computeMatchupMatrix } from "../matchup";
import { resolvePolicy } from "../../engine/ai/resolvePolicy";

const [subject, opponent, replacement] = designerExamples();
const [first, second] = subject.maneuvers;
const common = {
  source: "examples", subject, opponent, policyA: "balanced", policyB: "balanced",
  seedStart: 15001, count: 10, maxRounds: 8,
} as const;
const changes: DesignerInput["change"][] = [
  { kind: "damage", delta: 2 },
  { kind: "protection", delta: 2 },
  { kind: "archetype", replacement },
  { kind: "maneuvers", firstId: first.id, secondId: second.id },
];

describe("paired design studies", () =>
{
  it.each(changes)("round trips both decisions and events for $kind", change =>
  {
    const input = { ...common, change };
    const original = JSON.stringify(input);
    const study = runStudy(input);
    const text = exportStudy({ study, note: "Dalsza próba", hypotheticalPrice: study.control ? 0 : undefined });
    const copy = replayStudy(text);
    expect(exportStudy(copy)).toBe(text);
    expect(JSON.stringify(input)).toBe(original);
    for (const pair of study.comparison.pairs)
      expect(reproducePairedFight(copy.study.baseline, copy.study.variant, pair.seed).difference).toEqual(pair.difference);
  });

  it("uses the ordered matrix's actual win rate, including timeout leads", () =>
  {
    const input = { ...common, source: "matrix" as const, seedStart: 0, maxRounds: 100, change: changes[0] };
    const { baseline, comparison } = runStudy(input);
    const matrix = computeMatchupMatrix([subject, opponent].map(snapshot => ({ snapshot, policy: resolvePolicy(baseline.policyA) })), { count: common.count });
    const { eliminationWin, timeoutWin } = comparison.baseline.outcomes;
    expect((eliminationWin + timeoutWin) / common.count).toBe(matrix.winRates[0][1]);
  });

  it("keeps policies attached to their characters after swapping seats", () =>
  {
    const study = runStudy({ ...common, policyB: "basicAttack", change: changes[0] });
    const reverse = computeMatchupMatrix([
      { snapshot: opponent, policy: resolvePolicy(study.baseline.policyB) },
      { snapshot: subject, policy: resolvePolicy(study.baseline.policyA) },
    ], common);
    // Compare the second seat directly, not the opposite matrix cell where A rolls initiative first.
    const reversed = { ...study.baseline, a: opponent, b: subject, policyA: study.baseline.policyB, policyB: study.baseline.policyA };
    const { outcomes } = comparePairedFights(reversed, reversed).baseline;
    expect((outcomes.eliminationWin + outcomes.timeoutWin) / common.count).toBe(reverse.winRates[0][1]);
    expect(study.reversed.baselineWins).toBe(outcomes.eliminationLoss);
  });

  it("isolates price from action cost and retains the third arm", () =>
  {
    const study = runStudy({ ...common, change: changes[3] });
    const control = study.control!.configuration;
    expect(control.a.maneuvers).toEqual([]);
    expect(study.controlWins).toEqual(comparePairedFights(study.baseline, control).variant.outcomes.eliminationWin);
    expect(priceEffect(5, 3, 10, 2)).toEqual({ gain: 20, perUnit: 10 });
    expect(priceEffect(5, 3, 10, 4)).toEqual({ gain: 20, perUnit: 5 });
    expect(priceEffect(3, 5, 10, 0)).toEqual({ gain: -20, perUnit: null });
    expect(study.variant.a.maneuvers[0].cost).toEqual(second.cost);
  });

  it.each(["duel-13", "duel-14", "duel-15", "duel-16", "duel-17", "duel-18", "duel-19"])("keeps %s receipts frozen and accepts the nested amount of a healing effect", version =>
  {
    const healer = structuredClone(subject);
    healer.maneuvers[0].effects = [{ type: "heal", amount: { amount: 1, grade: 3, bonus: 2 } }];
    Object.assign(healer.maneuvers[0], { cooldown: null });
    const study = runStudy({ ...common, subject: healer, change: changes[0] }, version);
    const text = exportStudy({ study, note: "" });
    expect(replayStudy(text).study.baseline.rulesVersion).toBe(version);
    expect(exportStudy(replayStudy(text))).toBe(text);
  });

  it("checks the adjusted values without changing how earlier receipts replay", () =>
  {
    const nearLimit = structuredClone(subject);
    nearLimit.defenses[0].protection = 999_950;
    nearLimit.offenses[0].damageBonus.bonus = -999_950;
    const input = { ...common, subject: nearLimit };
    expect(() => prepareStudy({ ...input, change: { kind: "damage", delta: -51 } }))
      .toThrow(/Wariant po zmianie · atak 1 · obrażenia · premia/);
    expect(() => prepareStudy({ ...input, change: { kind: "protection", delta: 50 } })).not.toThrow();
    const higher = { ...input, change: { kind: "protection" as const, delta: 100 } };
    expect(() => prepareStudy(higher)).toThrow(/Wariant po zmianie · obrona 1 · ochrona pancerza/);
    expect(() => prepareStudy(higher, "duel-14")).not.toThrow();
  });

  it("applies replay bounds to all three roles before preparing a study", () =>
  {
    const tooHigh = structuredClone(subject);
    tooHigh.offenses[0].leadingWeapon.grade = 101;
    const tooMany = structuredClone(opponent);
    tooMany.offenses[0].leadingWeapon.amount = 110;
    expect(() => prepareStudy({ ...common, subject: tooHigh, change: changes[0] }))
      .toThrow(/Postać A · atak 1 · broń główna · ranga.*101.*100/);
    expect(() => runStudy({ ...common, opponent: tooMany, change: changes[1] }))
      .toThrow(/Przeciwnik B.*liczba kości.*110/);
    expect(() => prepareStudy({ ...common, change: { kind: "archetype", replacement: tooHigh } }))
      .toThrow(/Drugi archetyp.*ranga/);
    tooHigh.offenses[0].leadingWeapon.grade = 100;
    const study = runStudy({ ...common, subject: tooHigh, change: changes[0], count: 1 });
    const text = exportStudy({ study, note: "" });
    expect(exportStudy(replayStudy(text))).toBe(text);
  });

  it("rejects incomplete combat profiles even when matching invalid metrics would serialize as null", () =>
  {
    const study = runStudy({ ...common, count: 1, maxRounds: 1, change: changes[2] });
    const text = exportStudy({ study, note: "" });
    for (const path of [
      "subject.barrier", "opponent.maxHp", "subject.offenses.0.leadingWeapon.bonus",
      "opponent.defenses.0.protection", "change.replacement.skills.attributes.fencing.testBonus",
    ])
    {
      const file = JSON.parse(text);
      const keys = path.split(".");
      const last = keys.pop()!;
      const parent = keys.reduce((obj, key) => obj[key], file.input);
      expect(parent[last]).toBeDefined();
      delete parent[last];
      expect(() => replayStudy(JSON.stringify(file))).toThrow("Niepełny profil");
    }
  });

  it("rejects invalid roles, forged metrics, a different engine and oversized die grades", () =>
  {
    expect(() => prepareStudy({ ...common, change: { kind: "archetype", replacement: opponent } })).toThrow();
    expect(() => prepareStudy({ ...common, change: { kind: "damage", delta: 101 } })).toThrow();
    const study = runStudy({ ...common, change: changes[0] });
    const file = JSON.parse(exportStudy({ study, note: "" }));
    expect(() => replayStudy(JSON.stringify({ ...file, rulesVersion: "duel-12" }))).toThrow();
    const altered = structuredClone(file);
    altered.comparison.pairs[1].variant.rounds++;
    expect(() => replayStudy(JSON.stringify(altered))).toThrow("Niezgodność");
    file.input.subject.offenses[0].leadingWeapon.grade = 100000;
    expect(() => replayStudy(JSON.stringify(file))).toThrow("Nieobsługiwane");
  });
});
