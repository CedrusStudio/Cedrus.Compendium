import { describe, expect, it } from "vitest";
import { computeComboGraph } from "@/domain/combat-lab/analysis/combo";
import { computeStatistics } from "@/domain/combat-lab/analysis/distributions";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { CombatEvent } from "@/domain/combat-lab/engine/CombatLog";
import { basicAttackPolicy, greedyDamagePolicy, valuePolicy } from "@/domain/combat-lab/engine/ai/policy";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { aggregateResults } from "@/domain/combat-lab/simulation/aggregateResults";
import { runSimulation } from "@/domain/combat-lab/simulation/runSimulation";
import { summarizeCombat } from "@/domain/combat-lab/simulation/summarizeCombat";

describe("reporting combat outcomes", () => {
  it.each([{ hp: 40, wins: 0, draws: 10 }, { hp: 41, wins: 1, draws: 0 }])(
    "reports round limits at $hp HP without recording eliminations (P14, P20)",
    ({ hp, wins, draws }) => {
      const a = makeSnapshot("A", { maxHp: hp, defense: makeDefense("a", { protection: 50 }) });
      const b = makeSnapshot("B", { maxHp: 40, defense: makeDefense("b", { protection: 50 }) });
      const { results, summary } = runSimulation({
        a, b, maxRounds: 10, count: 10, seedStart: 1,
        policyA: basicAttackPolicy, policyB: basicAttackPolicy,
      });

      expect(summary.winRates.A ?? 0).toBe(wins);
      expect(summary.draws).toBe(draws);
      expect(summary.reasons.timeout).toBe(10);
      expect(summary.deathCauses).toEqual({});
      expect(results.every(result => result.deathCause === "none")).toBe(true);
      expect(computeStatistics(results).deathCauses).toEqual([]);
    },
  );

  it.each([
    { policy: greedyDamagePolicy, seed: 7, hp: 5, maxRounds: 1, name: "P21" },
    { policy: valuePolicy, seed: 0, hp: 10, maxRounds: 100, name: "P25" },
  ])("counts a riposte once, as a reaction by B, with $name's policy", ({ policy, seed, hp, maxRounds }) => {
    const reaction = toManeuverDefinition({
      id: "riposte", name: "Riposta", tags: [], description: "", price: 1, grade: 1,
      cooldown: 0, castTime: "Natychmiastowa",
      effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 15 }, damageType: "zwyczajne" }],
    });
    const a = makeSnapshot("attacker", { maxHp: hp, initiativeValue: 10, offense: makeOffense("a", 1, 3, 14) });
    const b = makeSnapshot("defender", { maxHp: 10, maneuvers: [reaction] });
    const log = runCombat(a, b, { seed, maxRounds, policyA: policy, policyB: policy });
    const raw = summarizeCombat(log);
    const uses = [{ name: "Riposta", side: "B", kind: "reaction", count: 1 }];

    expect(raw.maneuverUsage).toEqual({ Riposta: 1 });
    expect(raw.maneuverUses).toEqual(uses);
    expect(aggregateResults([raw]).maneuverUses).toEqual(uses);
    expect(computeComboGraph([log]).nodes).toEqual([{ id: "Riposta", label: "Riposta", count: 1 }]);
  });

  it("leaves the cause unknown in an older log even when HP fell on the final turn", () => {
    const result = summarizeCombat({
      seed: 1, schemaVersion: 1, events: [
        combatStart,
        { kind: "turnStart", actorId: "b", round: 1 },
        { kind: "statusTick", targetId: "b", status: "bleeding", amount: 10, remainingHp: 0 },
        { kind: "combatEnd", reason: "knockout", winnerId: "a", rounds: 1 },
      ],
    });

    expect(result.deathCause).toBe("none");
    expect(result.eliminationCauses).toEqual(["none"]);
    expect(aggregateResults([result]).eliminationCount).toBe(1);
  });

  it.each([{ causeEventIndex: 1, expected: "ability" }, { causeEventIndex: undefined, expected: "none" }])(
    "uses the recorded elimination cause even when the last damage differs",
    ({ causeEventIndex, expected }) => {
      const end = {
        kind: "combatEnd", reason: "knockout", winnerId: "a", rounds: 1,
        eliminations: [{ targetId: "b", causeEventIndex }],
      } satisfies CombatEvent & { eliminations: { targetId: string; causeEventIndex?: number }[] };
      const result = summarizeCombat({
        seed: 1, schemaVersion: 1, events: [
          combatStart,
          { kind: "damage", sourceId: "a", targetId: "b", amount: 15, remainingHp: -5, damageType: "zwyczajne" },
          { kind: "statusTick", targetId: "b", status: "bleeding", amount: 10, remainingHp: -15 },
          end,
        ],
      });

      expect(result.deathCause).toBe(expected);
      expect(result.eliminationCauses).toEqual([expected]);
    },
  );

  it.each([
    { recorded: true, expected: { ability: 1, bleeding: 1 } },
    { recorded: false, expected: { none: 2 } },
  ])("counts both eliminated combatants in a draw (recorded causes: $recorded)", ({ recorded, expected }) => {
    const end = {
      kind: "combatEnd", reason: "draw", winnerId: null, rounds: 1,
      ...(recorded && { eliminations: [{ targetId: "a", causeEventIndex: 1 }, { targetId: "b", causeEventIndex: 2 }] }),
    } satisfies CombatEvent & { eliminations?: { targetId: string; causeEventIndex: number }[] };
    const result = summarizeCombat({
      seed: 1, schemaVersion: 1, events: [
        combatStart,
        { kind: "damage", sourceId: "b", targetId: "a", amount: 15, remainingHp: -5, damageType: "zwyczajne" },
        { kind: "statusTick", targetId: "b", status: "bleeding", amount: 10, remainingHp: 0 },
        end,
      ],
    });
    const summary = aggregateResults([result]);

    expect(summary.draws).toBe(1);
    expect(summary.count).toBe(1);
    expect(summary.eliminationCount).toBe(2);
    expect(summary.deathCauses).toEqual(expected);
  });
});

const combatStart = {
  kind: "combatStart", seed: 1,
  combatants: [{ id: "a", name: "A", maxHp: 10 }, { id: "b", name: "B", maxHp: 10 }],
} satisfies CombatEvent;
