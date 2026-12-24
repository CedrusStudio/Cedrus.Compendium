import { describe, expect, it } from "vitest";
import { makeOffense, makeSnapshot } from "./engineFixtures";
import { basicAttackPolicy, greedyDamagePolicy } from "../ai/policy";
import { runCombat } from "../runCombat";
import { DUEL_20_RULES_VERSION } from "../../persistence/SavedSimulation";
import { reproduceFight } from "../../persistence/reproduceFight";
import { describeEvent } from "@/domain/combat-lab/replay/describeEvent";
import { computeMeta } from "@/domain/combat-lab/analysis/meta";
import { computeMatchupMatrix } from "@/domain/combat-lab/analysis/matchup";
import { computeSynergy } from "@/domain/combat-lab/analysis/synergy";
import { compareTuning, NO_OVERRIDES } from "@/domain/combat-lab/tuning/parameters";
import { compareScenarios, SCENARIO_PRESETS } from "@/domain/combat-lab/scenario/scenario";
import { runSimulation } from "@/domain/combat-lab/simulation/runSimulation";

describe("identity and initiative in duels", () => {
  it("preserves duel-20 tie-breaks with full modifiers", () => {
    // Seed 1067 rolls 1:3, 4:6, 1:6. The first combatant adds two each time.
    const a = makeSnapshot("A", { initiativeValue: 1 });
    a.initiative.testBonus = 1;
    const b = makeSnapshot("B");
    const configuration = { a, b, count: 1, seedStart: 1067, rulesVersion: DUEL_20_RULES_VERSION };
    const log = reproduceFight(configuration, 1067);
    const initiative = log.events.find(e => e.kind === "initiative")!;
    expect(initiative.order).toEqual([
      { id: "B", roll: 3, tieBreaks: [6, 6] },
      { id: "A", roll: 3, tieBreaks: [6, 3] },
    ]);
    expect(describeEvent(initiative, id => id)).toContain("6 → 6");
    expect(log.events.find(e => e.kind === "turnStart")?.actorId).toBe("B");
    expect(reproduceFight(JSON.parse(JSON.stringify(configuration)), 1067)).toEqual(log);
  });

  it("uses unmodified k6 for both fighters until the tie is broken, preserving the established results", () => {
    const a = makeSnapshot("A");
    a.initiative = { grade: 4, value: 1, testBonus: 1, bonus: 0 };
    const b = makeSnapshot("B");
    const log = runCombat(a, b, { seed: 55, maxRounds: 1 });
    const initiative = log.events.find(event => event.kind === "initiative")!;
    expect(initiative).toEqual({ kind: "initiative", tieBreakDie: 6, order: [
      { id: "B", roll: 6, tieBreaks: [5, 2] },
      { id: "A", roll: 6, tieBreaks: [5, 1] },
    ] });
    expect(describeEvent(initiative, id => id)).toBe("Inicjatywa: B (6 · rozstrzygnięcie k6: 5 → 2), A (6 · rozstrzygnięcie k6: 5 → 1)");
    expect(log.events.find(event => event.kind === "turnStart")?.actorId).toBe("B");
  });

  it("does not use technical IDs for ordering or future rolls on any of 400 seeds", () => {
    const a = makeSnapshot("A");
    const b = makeSnapshot("B");
    const run = (id: string) => runSimulation({ a: { ...a, id }, b, count: 400, seedStart: 1 })
      .results.map(r => ({ ...r, winnerId: r.winnerId === id ? "focal" : r.winnerId }));
    expect(run("A")).toEqual(run("Z"));
  });

  it("terminates for invalid dice instead of looping on constant ties", () => {
    const a = makeSnapshot("a");
    a.initiative.grade = 0;
    expect(() => runCombat(a, { ...a, id: "b" }, { seed: 0 })).toThrow(/initiative/i);
  });

  it("lets a character fight a second copy, with separate target and actor IDs", () => {
    const a = makeSnapshot("card");
    const log = runCombat(a, a, { seed: 7 });
    const start = log.events.find(e => e.kind === "combatStart")!;
    expect(new Set(start.combatants.map(c => c.id)).size).toBe(2);
    const attacks = log.events.filter(e => e.kind === "attack");
    expect(attacks.length).toBeGreaterThan(0);
    expect(attacks.every(e => e.actorId !== e.targetId)).toBe(true);
    expect(log.events.at(-1)).toMatchObject({ kind: "combatEnd", reason: "knockout" });
    expect(a.id).toBe("card");
  });

  it("preserves separate policies when the same card plays both sides", () => {
    const card = makeSnapshot("fighter");
    card.maneuvers = [{
      id: "m", name: "strike", grade: 1, description: "", price: 1, tags: [], castTime: "Standardowa",
      cost: { castTime: "Standardowa" }, hardRequirements: [],
      effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 90 }, damageType: "zwyczajne" }],
    }];
    for (const [policyA, policyB, side] of [
      [greedyDamagePolicy, basicAttackPolicy, "A"],
      [basicAttackPolicy, greedyDamagePolicy, "B"],
    ] as const) {
      const log = runCombat(card, card, { seed: 1, policyA, policyB });
      expect(log.events.at(-1)).toMatchObject({ winnerId: "fighter:" + side });
      expect(log.events.filter(e => e.kind === "maneuver")).toHaveLength(1);
    }
  });

  it("passes the scenario distance to the simulator", () => {
    const shooter = makeSnapshot("shooter", { maxHp: 1, attackKind: "rangedPhysical", precisionValue: 5, initiativeValue: 10 });
    const target = makeSnapshot("target", { maxHp: 1, offense: makeOffense("empty", 0, 3) });
    const settings = { ...SCENARIO_PRESETS[0]!, maxRounds: 1 };
    const report = compareScenarios(shooter, target,
      [{ ...settings, distanceST: 3 }, { ...settings, distanceST: 12 }], { count: 3 });
    expect(report.rows.map(r => r.winRateA)).toEqual([1, 0]);
    expect(report.rows.map(r => r.draws)).toEqual([0, 3]);
  });

  it("uses the same participant keys in summaries, rosters and every pairwise comparison", () => {
    const strong = makeSnapshot("same", { initiativeValue: 12, offense: makeOffense("s", 1, 3, 20) });
    const weak = makeSnapshot("same", { maxHp: 10 });
    const opts = { count: 4 };
    const roster = [{ snapshot: strong }, { snapshot: weak }];
    const matrix = computeMatchupMatrix(roster, opts);
    expect(matrix.winRates).toEqual([[null, 1], [0, null]]);
    expect(new Set(matrix.combatants.map(c => c.id)).size).toBe(2);
    const { ranking } = computeMeta(roster, opts);
    expect(ranking.map(row => row.averageWinRate)).toEqual([1, 0]);
    expect(ranking.map(row => row.id)).toEqual(matrix.combatants.map(c => c.id));
    expect(compareTuning(strong, weak, NO_OVERRIDES, opts).baseline.winRate).toBe(1);
    expect(computeSynergy(weak, strong, opts).baselineWinRate).toBe(0);
    expect(compareScenarios(strong, weak, [SCENARIO_PRESETS[0]!], opts).rows[0])
      .toMatchObject({ winRateA: 1, winRateB: 0 });
    expect(weak.id).toBe(strong.id);
  });
});
