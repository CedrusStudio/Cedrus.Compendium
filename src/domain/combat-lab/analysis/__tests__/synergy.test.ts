import { describe, it, expect } from "vitest";
import { computeSynergy } from "@/domain/combat-lab/analysis/synergy";
import { greedyDamagePolicy, basicAttackPolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { makeSnapshot, makeOffense } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import type { CombatantSnapshot, SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";

const damageManeuver = (id: string, bonus: number): ManeuverDefinition => ({
  id, name: id, grade: 1, description: "", price: 1, tags: [],
  castTime: "Standardowa", cooldown: 0, cost: { castTime: "Standardowa" }, hardRequirements: [],
  effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus }, damageType: "nieuchronne" }],
});

describe("computeSynergy()", () => {
  it("gives a strong damage maneuver a positive contribution", () => {
    const subject = makeSnapshot("subject", {
      offense: makeOffense("so", 1, 3, 0),
      maneuvers: [damageManeuver("burst", 20)],
      initiativeValue: 5,
      maxHp: 40,
    });
    const opponent = makeSnapshot("opponent", { offense: makeOffense("oo", 1, 3, 0), maxHp: 40 });

    const report = computeSynergy(subject, opponent, { count: 200, subjectPolicy: greedyDamagePolicy, opponentPolicy: basicAttackPolicy });

    expect(report.elements).toHaveLength(1);
    expect(report.elements[0]!.id).toBe("burst");
    expect(report.elements[0]!.contribution).toBeGreaterThan(0);
    expect(report.baselineWinRate).toBeGreaterThan(report.elements[0]!.withoutWinRate);
  });

  it("ablacja obejmuje postawę — obronna postawa ma dodatni wkład", () => {
    const subject = makeSnapshot("subject", {
      offense: makeOffense("so", 1, 3, 0),
      initiativeValue: 5,
      maxHp: 40,
    });
    const withStance = {
      ...subject,
      stance: { name: "Mur Tarcz", baseGrade: 1, variantsByGrade: { 1: [{ type: "stat" as const, mode: "self" as const, duration: 1, protection: 8 }] } },
    };
    const opponent = makeSnapshot("opponent", { offense: makeOffense("oo", 1, 3, 0), maxHp: 40 });

    const report = computeSynergy(withStance, opponent, { count: 120, subjectPolicy: greedyDamagePolicy, opponentPolicy: basicAttackPolicy });

    const stance = report.elements.find(e => e.id === "stance:Mur Tarcz");
    expect(stance).toBeDefined();
    expect(stance!.contribution).toBeGreaterThan(0);
  });

  it("measures removing the configured second stance independently", () => {
    const perfection: ManeuverDefinition = {
      ...damageManeuver("Perfekcja", 0), warrior: "perfection", effects: [], cooldown: 6,
    };
    const mode: SnapshotMode = {
      name: "Second",
      baseGrade: 1,
      variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, physicalDamage: 50 }] },
    };
    const subject = {
      ...makeSnapshot("subject", {
        offense: makeOffense("so", 1, 3, 0), initiativeValue: 30, maxHp: 40, maneuvers: [perfection],
      }),
      stance: { ...mode, name: "Primary", variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, resistance: 1 }] } },
      perfectionStance: mode,
    } satisfies CombatantSnapshot;
    const opponent = makeSnapshot("opponent", { offense: makeOffense("oo", 1, 3, 10), maxHp: 40 });

    const report = computeSynergy(subject, opponent, {
      count: 40, subjectPolicy: greedyDamagePolicy, opponentPolicy: basicAttackPolicy,
    });

    expect(report.elements.find(element => element.id === "perfectionStance:Second")?.contribution).toBeGreaterThan(0);
  });

  it("keeps a second-slot stance available in the repertoire when removing its reservation", () => {
    const perfection: ManeuverDefinition = {
      ...damageManeuver("Perfekcja", 0), warrior: "perfection", effects: [], cooldown: 6,
    };
    const second: SnapshotMode = {
      name: "Second",
      baseGrade: 1,
      variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, physicalDamage: 50 }] },
    };
    const subject: CombatantSnapshot = {
      ...makeSnapshot("subject", {
        offense: makeOffense("weak", 0, 0), initiativeValue: 30, maxHp: 12, maneuvers: [perfection],
      }),
      stance: { ...second, name: "Primary", variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, resistance: 1 }] } },
      perfectionStance: second,
      stanceOptions: [second],
    };
    const opponent = makeSnapshot("opponent", { offense: makeOffense("strong", 1, 3, 12), maxHp: 20 });
    const enterAvailableStance: ActionPolicy = {
      name: "enter available stance",
      chooseAction: (_actor, _opponent, options) =>
        options.find(action => action.kind === "stanceChange" || action.kind === "maneuver") ?? options[0]!,
    };

    const report = computeSynergy(subject, opponent, {
      count: 1, maxRounds: 1, subjectPolicy: enterAvailableStance, opponentPolicy: basicAttackPolicy,
    });

    expect(report.baselineWinRate).toBe(1);
    expect(report.elements.find(element => element.id === "perfectionStance:Second"))
      .toMatchObject({ withoutWinRate: 1, contribution: 0 });
  });

  it("ranks a bigger maneuver above a smaller one", () => {
    const subject = makeSnapshot("s", {
      offense: makeOffense("so", 1, 3, 0),
      maneuvers: [damageManeuver("big", 25), damageManeuver("small", 3)],
      initiativeValue: 5, maxHp: 45,
    });
    const opponent = makeSnapshot("o", { offense: makeOffense("oo", 1, 3, 0), maxHp: 45 });

    const report = computeSynergy(subject, opponent, { count: 150, subjectPolicy: greedyDamagePolicy, opponentPolicy: basicAttackPolicy });
    expect(report.elements[0]!.id).toBe("big");
  });

  it("reports progress for baseline + each maneuver", () => {
    const subject = makeSnapshot("s", { maneuvers: [damageManeuver("a", 5), damageManeuver("b", 5)] });
    const opponent = makeSnapshot("o");
    const seen: number[] = [];
    computeSynergy(subject, opponent, { count: 20 }, (done, total) => { seen.push(done); expect(total).toBe(3); });
    expect(seen).toEqual([1, 2, 3]);
  });

  it("ablates spells too and credits a strong spell", () => {
    const subject = {
      // The spell can be used once per fight. Isolate damage synergy from an unlucky miss.
      ...makeSnapshot("caster", { offense: makeOffense("so", 1, 3, 0), initiativeValue: 5, maxHp: 45, precisionValue: 20 }),
      spells: [{ id: "fb", name: "Fireball", offense: makeOffense("fb-off", 4, 8, 12), costEssence: 0, castTime: "Standardowa" as const, cooldown: 0 }],
      startingResources: { essence: 1000 },
    };
    const opponent = makeSnapshot("o", { offense: makeOffense("oo", 1, 3, 0), maxHp: 45 });

    const report = computeSynergy(subject, opponent, { count: 150, subjectPolicy: greedyDamagePolicy, opponentPolicy: basicAttackPolicy });
    const fireball = report.elements.find(e => e.id === "fb");
    expect(fireball).toBeDefined();
    expect(fireball!.contribution).toBeGreaterThan(0);
  });

  it("separates unavailable rules from a measured zero and does not schedule fake comparisons", () => {
    const group = { ...damageManeuver("Stadne Wycie", 10), effects: [], simulatable: false, unsupportedReason: "Brak stada" };
    const manual = { ...damageManeuver("unmapped", 1), effects: [] };
    const subject = { ...makeSnapshot("s", { maneuvers: [group, manual, damageManeuver("real", 0)] }),
      stance: { name: "Ściana z tarcz", baseGrade: 3, variantsByGrade: { 3: [] } } };
    const steps: number[][] = [];
    const result = computeSynergy(subject, makeSnapshot("o", { maneuvers: [manual] }), { count: 5 },
      (done, total) => steps.push([done, total]));
    expect(result.elements).toMatchObject([{ id: "real", contribution: 0 }]);
    expect(result.subjectNotes.map(n => n.name)).toEqual(["Stadne Wycie", "unmapped", "Ściana z tarcz"]);
    expect(result.opponentNotes).toMatchObject([{ name: "unmapped", support: "manual" }]);
    expect(steps).toEqual([[1, 2], [2, 2]]);
  });

  it("is deterministic", () => {
    const build = () => makeSnapshot("s", { maneuvers: [damageManeuver("a", 10)], initiativeValue: 3 });
    const opp = () => makeSnapshot("o");
    const a = computeSynergy(build(), opp(), { count: 100, subjectPolicy: greedyDamagePolicy });
    const b = computeSynergy(build(), opp(), { count: 100, subjectPolicy: greedyDamagePolicy });
    expect(a).toEqual(b);
  });
});
