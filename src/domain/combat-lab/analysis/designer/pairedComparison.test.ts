import { describe, expect, it } from "vitest";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { comparePairedFights, countEliminations, MAX_DESIGNER_SEED, reproducePairedFight } from "./pairedComparison";
import { firstPairedDifference, pairedEventFieldChanges } from "./pairedEvents";

function flatOffense(bonus: number)
{
  const offense = makeOffense("sword", 0, 3);
  offense.damageBonus.bonus = bonus;
  return offense;
}

function move(name: string, effects: Effect[], castTime: "Standardowa" | "Natychmiastowa" = "Standardowa")
{
  return toManeuverDefinition({ id: name, name, grade: 1, description: "", tags: [], price: 1, cooldown: 1, castTime, effects });
}

function configuration(overrides: Partial<SavedSimulationConfiguration> = {}): SavedSimulationConfiguration
{
  return {
    a: makeSnapshot("A", { initiativeValue: 30, offense: flatOffense(10) }),
    b: makeSnapshot("B", { offense: flatOffense(0) }),
    count: 3, seedStart: 17, maxRounds: 1, rulesVersion: COMBAT_RULES_VERSION,
    ...overrides,
  };
}

describe("paired combat comparison", () =>
{
  it("replays corresponding seeds and finds the first mechanical change without retaining logs in results", () =>
  {
    const baseline = configuration();
    const variant = { ...baseline, a: { ...baseline.a, id: "copy", name: "Wariant", offenses: [flatOffense(12)] } };
    const inputsBefore = structuredClone([baseline, variant]);
    const result = comparePairedFights(baseline, variant);

    expect(result.pairs.map(pair => pair.seed)).toEqual([17, 18, 19]);
    expect(result.baseline).toMatchObject({ rounds: { 1: 3 }, hpLost: { A: 0, B: 30 }, outcomes: { timeoutWin: 3 } });
    expect(result.variant).toMatchObject({ rounds: { 1: 3 }, hpLost: { A: 0, B: 36 }, outcomes: { timeoutWin: 3 } });
    for (const pair of result.pairs)
    {
      const replay = reproducePairedFight(baseline, variant, pair.seed);
      const firstAttack = replay.baseline.events.findIndex(event => event.kind === "attack");
      expect(pair.difference).toEqual({ index: firstAttack, baselineKind: "attack", variantKind: "attack" });
      expect(replay.difference).toEqual(pair.difference);
      expect(replay.baseline).toEqual(reproduceFight(baseline, pair.seed));
      expect(replay.variant).toEqual(reproduceFight(variant, pair.seed));
      expect(pairedEventFieldChanges(replay.baseline, replay.variant, firstAttack)).toContainEqual({
        path: ["remainingHp"], baseline: 30, variant: 28,
      });
      expect(pairedEventFieldChanges(replay.baseline, replay.variant, firstAttack).map(change => change.path[0]))
        .not.toContain("actorId");
    }
    expect([baseline, variant]).toEqual(inputsBefore);
  });

  it("keeps unchanged sequences equal across participant IDs, display names and serialized copies", () =>
  {
    const baseline = configuration();
    const copy: SavedSimulationConfiguration = JSON.parse(JSON.stringify(baseline));
    const variant = { ...copy, a: { ...copy.a, id: "different-id", name: "Inna etykieta" } };
    const result = comparePairedFights(baseline, variant);

    expect(result.pairs.map(pair => pair.difference)).toEqual([null, null, null]);
    expect(result.variant).toEqual(result.baseline);
  });

  it("reports an extra event when the common prefix is identical", () =>
  {
    const config = configuration();
    const log = reproduceFight(config, config.seedStart);
    const shorter = { ...log, events: log.events.slice(0, -1) };

    expect(firstPairedDifference(shorter, log)).toEqual({
      index: shorter.events.length, baselineKind: null, variantKind: "combatEnd",
    });
  });

  it("treats side ownership in nested receipts and initial HP as mechanical data", () =>
  {
    const base = {
      seed: 1, schemaVersion: 1,
      events: [
        { kind: "combatStart", seed: 1, combatants: [{ id: "A", name: "a", maxHp: 10 }, { id: "B", name: "b", maxHp: 10 }] },
        { kind: "modeLifecycle", actorId: "A", modeSource: { slot: "stance", name: "Postawa", grade: 1, ownerId: "A" }, change: "entered" },
      ],
    } satisfies CombatLog;
    const variant = structuredClone(base);
    variant.events[1]!.modeSource!.ownerId = "B";
    expect(firstPairedDifference(base, variant)).toEqual({ index: 1, baselineKind: "modeLifecycle", variantKind: "modeLifecycle" });

    variant.events[0]!.combatants![0]!.maxHp = 12;
    variant.events[0]!.combatants![0]!.name = "Kopia";
    expect(firstPairedDifference(base, variant)).toEqual({ index: 0, baselineKind: "combatStart", variantKind: "combatStart" });
    expect(pairedEventFieldChanges(base, variant, 0)).toEqual([
      { path: ["combatants", "0", "maxHp"], baseline: 10, variant: 12 },
    ]);
  });

  it("counts actual HP loss after barrier absorption, including damage taken again after healing", () =>
  {
    const heal = move("Regeneracja", [{ type: "heal", amount: { amount: 0, grade: 0, bonus: 6 } }]);
    const config = configuration({
      count: 1, maxRounds: 2,
      b: makeSnapshot("B", { barrier: 4, offense: flatOffense(0), maneuvers: [heal] }),
      policyB: { name: "scripted", sequence: [heal.name, heal.name] },
    });

    const { baseline } = comparePairedFights(config, config);
    expect(baseline).toMatchObject({ rounds: { 2: 1 }, hpLost: { A: 0, B: 16 },
      maneuverUses: [{ side: "B", kind: "maneuver", name: heal.name, count: 2 }],
    });
    const healEvents = reproduceFight(config, config.seedStart).events.filter(event => event.kind === "heal");
    expect(healEvents.map(event => event.remainingHp)).toEqual([40, 36]);
  });

  it("counts only explicitly lost turns and keeps proactive and reactive maneuver usage distinct", () =>
  {
    const stun = move("Ogłuszenie", [{ type: "control", control: "stun", duration: 1 }]);
    const reaction = move("Osłona", [{ type: "stat", mode: "self", parry: 2, duration: 1, roundEnd: true }], "Natychmiastowa");
    const baseline = configuration({
      b: {
        ...makeSnapshot("B", { maneuvers: [reaction], offense: flatOffense(0) }),
        stance: { name: "Obrona", baseGrade: 1, variantsByGrade: { 1: [{ type: "forbidAction", action: "attack", duration: 0 }] } },
      },
      policyB: { name: "scripted", sequence: [reaction.name] },
    });
    const variant = { ...baseline, a: { ...baseline.a, maneuvers: [stun] }, policyA: { name: "scripted", sequence: [stun.name] } };
    const result = comparePairedFights(baseline, variant);

    expect(reproduceFight(baseline, baseline.seedStart).events).toContainEqual({ kind: "pass", actorId: "B", reason: "attackForbidden" });
    expect(result.baseline.lostTurns).toEqual({ A: 0, B: 0 });
    expect(result.variant.lostTurns).toEqual({ A: 0, B: 3 });
    expect(result.baseline.maneuverUses).toEqual([{ name: reaction.name, side: "B", kind: "reaction", count: 3 }]);
    expect(result.variant.maneuverUses).toEqual([{ name: stun.name, side: "A", kind: "maneuver", count: 3 }]);
  });

  it.each([
    { aDamage: 7, bDamage: 0, initiativeB: 0, reserves: {}, outcome: "eliminationWin" },
    { aDamage: 0, bDamage: 7, initiativeB: 0, reserves: {}, outcome: "eliminationLoss" },
    { aDamage: 3, bDamage: 0, initiativeB: 0, reserves: {}, outcome: "timeoutWin" },
    { aDamage: 0, bDamage: 3, initiativeB: 0, reserves: {}, outcome: "timeoutLoss" },
    { aDamage: 0, bDamage: 0, initiativeB: 0, reserves: {}, outcome: "unresolved" },
    { aDamage: 7, bDamage: 7, initiativeB: 30, reserves: { lethalHealth: 4, lethalRounds: 1 }, outcome: "draw" },
  ] as const)("classifies $outcome separately", ({ aDamage, bDamage, initiativeB, reserves, outcome }) =>
  {
    const config = configuration({
      a: makeSnapshot("A", { maxHp: 5, offense: flatOffense(aDamage), ...reserves }),
      b: makeSnapshot("B", { maxHp: 5, offense: flatOffense(bDamage), initiativeValue: initiativeB }),
    });
    expect(comparePairedFights(config, config).baseline.outcomes[outcome]).toBe(3);
    expect(countEliminations(config)).toBe(outcome === "eliminationWin" ? 3 : 0);
  });

  it.each([
    { seedStart: -1 }, { seedStart: 1.5 }, { seedStart: MAX_DESIGNER_SEED }, { count: 0 },
    { count: 1001 }, { count: NaN }, { maxRounds: undefined }, { maxRounds: 101 }, { rulesVersion: "duel-12" },
  ])("rejects invalid comparison bounds or rules, %o", invalid =>
  {
    const config = configuration(invalid);
    expect(() => comparePairedFights(config, config)).toThrow();
  });

  it("requires matching seeds and fight conditions and validates individual replay seeds", () =>
  {
    const config = configuration();
    const frozen = { ...config, rulesVersion: "duel-13" };
    expect(() => comparePairedFights(frozen, frozen)).not.toThrow();
    expect(() => comparePairedFights(config, frozen)).toThrow(/matching rules/);
    expect(() => comparePairedFights(config, { ...config, seedStart: 18 })).toThrow(/matching seed/);
    expect(() => comparePairedFights(config, { ...config, count: 2 })).toThrow(/matching seed/);
    expect(() => comparePairedFights(config, { ...config, b: { ...config.b, maxHp: 44 } })).toThrow(/matching opponent/);
    expect(() => comparePairedFights(config, { ...config, policyB: { name: "value" } })).toThrow(/matching opponent/);
    expect(() => comparePairedFights(config, { ...config, maxRounds: 2 })).toThrow(/round limit/);
    expect(() => comparePairedFights(config, { ...config, distanceST: 8 })).toThrow(/distance/);
    expect(() => reproducePairedFight(config, config, 16)).toThrow(/outside/);
    expect(() => reproducePairedFight(config, config, 20)).toThrow(/outside/);
    expect(() => reproducePairedFight(config, config, 17.5)).toThrow(/outside/);

    const lastSeed = configuration({ seedStart: MAX_DESIGNER_SEED, count: 1 });
    expect(reproducePairedFight(lastSeed, lastSeed, MAX_DESIGNER_SEED).baseline.seed).toBe(MAX_DESIGNER_SEED);
  });
});
