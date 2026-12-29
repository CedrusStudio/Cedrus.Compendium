import { describe, expect, it } from "vitest";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { designerExamples } from "../../analysis/designer/examples";
import { exportStudy, replayStudy } from "../../analysis/designer/receipt";
import { runStudy } from "../../analysis/designer/study";
import type { Effect } from "../../effects/Effect";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { canReplay } from "../../persistence/reproduceFight";
import { DUEL_23_RULES_VERSION } from "../../persistence/SavedSimulation";
import { availableActions, availableStanceChanges } from "../actionEconomy";
import { scriptedPolicy } from "../ai/policy";
import { bestiaryDescription, bestiaryRanks, type BestiaryRule } from "../bestiaryRules";
import type { SnapshotMode } from "../CombatantSnapshot";
import { createRuntime } from "../CombatState";
import { duelManeuver, maneuverOmission, ruleNotes } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { makeOffense, makeSnapshot } from "./engineFixtures";

function reviewed(rule: BestiaryRule, grade = 1)
{
  const { name, castTime, cooldown, tags, structuredRequirements } = bestiaryRanks.find(r => r.rule === rule && r.grade === grade)!;
  return duelManeuver(toManeuverDefinition({
    id: rule, name, grade, castTime, cooldown, tags: [...tags], price: 2,
    structuredRequirements: structuredRequirements && [...structuredRequirements],
    description: bestiaryDescription(name, grade)!,
  }));
}

const stat = (physicalDamage: number): Effect => ({ type: "stat", mode: "self", duration: 1, physicalDamage });
const stance = (name: string, value: number): SnapshotMode => ({
  name, baseGrade: 1, variantsByGrade: { 1: [stat(value)], 2: [stat(value + 1)], 3: [stat(value + 2)] },
});

function flat(bonus: number)
{
  const offense = makeOffense("flat", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

const fighter = (grade = 1) => ({
  ...makeSnapshot("A", { initiativeValue: 30, maxHp: 180, offense: flat(10), maneuvers: [reviewed("perfection", grade)] }),
  stance: stance("Main", 1), perfectionStance: stance("Extra", 3),
});
const opponent = makeSnapshot("B", { maxHp: 180, offense: flat(1) });
const archer = makeSnapshot("B", { maxHp: 180, offense: flat(10), attackKind: "rangedPhysical",
  precisionValue: 30, maneuvers: [reviewed("dissonanceShot")] });
const options = { seed: 2, maxRounds: 4, policyA: scriptedPolicy(["Perfekcja"]), policyB: scriptedPolicy(["Strzał Dysonansu"]) };
const stun: ManeuverDefinition = { id: "stop", name: "Stop", grade: 1, price: 0, tags: [], hardRequirements: [],
  effects: [{ type: "status", status: "stun", duration: 1 }], description: "", cost: { castTime: "Standardowa" },
  castTime: "Standardowa", cooldown: 0 };

describe("M11.5 stance maneuvers in a complete duel", () =>
{
  it.each([1, 2, 3])("applies both passives immediately and counts exactly grade %i + 1 turns", grade =>
  {
    const subject = fighter(grade);
    const log = runCombat(subject, opponent, { ...options, maxRounds: 5 });
    const strikes = log.events.filter(e => e.kind === "attack").filter(e => e.actorId === "A");
    expect(strikes.map(e => e.raw)).toEqual(Array.from({ length: 5 }, (_, i) => i <= grade ? 14 : 11));
    const turns = log.events.filter(e => e.kind === "turnEnd").filter(e => e.actorId === "A");
    expect(turns.map(e => e.perfectionRemaining)).toEqual(Array.from({ length: 5 }, (_, i) => i <= grade ? grade - i : undefined));
    expect(log.events.filter(e => e.kind === "maneuver")).toHaveLength(1);
    expect(runCombat(structuredClone(subject), opponent, { ...options, maxRounds: 5 })).toEqual(log);
  });

  it("counts a lost turn and retains the primary only", () =>
  {
    const { events } = runCombat(fighter(), { ...opponent, maneuvers: [stun] },
      { ...options, maxRounds: 3, policyB: scriptedPolicy(["Stop"]) });
    expect(events).toContainEqual(expect.objectContaining({ kind: "pass", actorId: "A", reason: "controlled" }));
    expect(events.filter(e => e.kind === "attack").filter(e => e.actorId === "A").map(e => e.raw)).toEqual([14, 11]);
    expect(events).toContainEqual(expect.objectContaining({ kind: "turnEnd", actorId: "A", round: 2, perfectionRemaining: 0 }));
  });

  it.each(["stance", "perfectionStance"])("allows Perfekcja but respects an attack ban from %s", slot =>
  {
    const defensive: SnapshotMode = { name: "Full", baseGrade: 1,
      variantsByGrade: { 1: [{ type: "forbidAction", action: "attack", duration: 0 }] } };
    const { events } = runCombat({ ...fighter(), [slot]: defensive }, opponent, { ...options, maxRounds: 1 });
    expect(events.find(e => e.kind === "maneuver")).toMatchObject({ maneuverId: "perfection" });
    expect(events).toContainEqual(expect.objectContaining({ kind: "pass", actorId: "A", reason: "attackForbidden" }));
    expect(events.filter(e => e.kind === "attack").map(e => e.actorId)).toEqual(["B"]);
  });

  it("reserves the second family and refuses a duplicate, a missing choice or a reverse ban", () =>
  {
    const a = fighter();
    const runtime = createRuntime({ ...a, stanceOptions: [a.stance, a.perfectionStance, stance("Third", 4)] });
    expect(availableStanceChanges(runtime)).toMatchObject([{ stance: { name: "Third" } }]);
    const conflict: SnapshotMode = { name: "Forbidden", baseGrade: 1,
      variantsByGrade: { 1: [{ type: "forbidTag", tag: "attack", scope: "stances", duration: 0 }] } };
    for (const second of [undefined, { ...a.stance, baseGrade: 2 }, conflict])
    {
      const current = { ...a, stance: { ...a.stance, tags: ["attack"] }, perfectionStance: second };
      expect(maneuverOmission(a.maneuvers[0]!, current)).toBeTruthy();
      expect(availableActions(createRuntime(current)).some(row => row.kind === "maneuver")).toBe(false);
    }
    expect(maneuverOmission(a.maneuvers[0]!, { ...a, perfectionStance: undefined })).toMatch(/dwóch/);
  });

  it("promotes both current stances on top of accumulation for one round, excluding the state", () =>
  {
    const a = fighter(3);
    const rank: ManeuverDefinition = { ...stun, id: "rank", name: "Rank",
      effects: [{ type: "stanceRank", delta: 1, duration: 2, target: "stance" }] };
    a.maneuvers.push(rank, reviewed("flash"));
    const { events } = runCombat({ ...a, state: stance("State", 2) }, opponent,
      { ...options, policyA: scriptedPolicy(["Rank", "Perfekcja", "Przebłysk"]) });
    expect(events.filter(e => e.kind === "attack").filter(e => e.actorId === "A").map(e => e.raw)).toEqual([13, 20, 18, 16]);
    const flash = events.filter(e => e.kind === "maneuver").find(e => e.maneuverId === "flash");
    expect(flash?.flash).toEqual([{ name: "Main", from: 2, to: 3 }, { name: "Extra", from: 2, to: 3 }]);
    expect(events.filter(e => e.kind === "reaction")).toHaveLength(0);
  });

  it("keeps the other promotion when the Wojmistrz variant for rank II is missing", () =>
  {
    const subject = fighter();
    subject.stance.variantsByGrade[2] = [];
    subject.stance.warlordGrades = [1, 2];
    subject.maneuvers.push(reviewed("flash"));
    const { events } = runCombat(subject, opponent, { ...options, maxRounds: 1, policyA: scriptedPolicy(["Perfekcja", "Przebłysk"]) });
    expect(events.find(e => e.kind === "attack")).toMatchObject({ raw: 14 });
    expect(events).toContainEqual(expect.objectContaining({ kind: "modeLifecycle", reason: "brak zadeklarowanego wariantu premii" }));
  });

  it("spends the immediate slot in reaction and upgrades the incoming defense once", () =>
  {
    const subject = { ...fighter(), maneuvers: [reviewed("flash")], stance: {
      name: "Parry", baseGrade: 1, variantsByGrade: {
        1: [{ type: "stat", mode: "self", duration: 1, parry: 1 }],
        2: [{ type: "stat", mode: "self", duration: 1, parry: 4 }],
      },
    } satisfies SnapshotMode };
    const { events } = runCombat(subject, { ...makeSnapshot("B", { initiativeValue: 60, offense: flat(9) }) },
      { ...options, maxRounds: 2, policyA: scriptedPolicy(["Przebłysk"]) });
    expect(events.filter(e => e.kind === "reaction")).toHaveLength(1);
    expect(events.filter(e => e.kind === "maneuver")).toHaveLength(0);
    expect(events.filter(e => e.kind === "attack").filter(e => e.actorId === "B").map(e => e.dealt)).toEqual([5, 8]);
  });

  it("removes both after the hit, keeps the state and restores both after the locked turn", () =>
  {
    const a = { ...fighter(3), state: stance("State", 2), barrier: 10, balance: { grade: 1, bonus: 0 } };
    const log = runCombat(a, archer, options);
    const shot = log.events.find(e => e.kind === "rangedAttack");
    expect(shot?.dissonance).toMatchObject({ hpLost: 0, st: 3, failed: true, droppedStances: ["Main", "Extra"] });
    expect(log.events.filter(e => e.kind === "attack").map(e => e.raw)).toEqual([16, 12, 16, 16]);
    expect(log.events).toContainEqual(expect.objectContaining({ kind: "turnEnd", actorId: "A", round: 2,
      perfectionRemaining: 2, stanceLockEnded: true }));
    const rows = collectAbilityEvidence(log, [a, archer]);
    for (const id of ["perfection", "dissonanceShot"])
      expect(rows.find(row => row.id === id)?.observations.length).toBeGreaterThan(0);
  });

  it("checks a target without stances before its turn, counting only HP lost after the barrier", () =>
  {
    const defender = { ...opponent, barrier: 5, balance: { grade: 1, bonus: 0 } };
    const source = { ...archer, id: "A", initiative: { ...archer.initiative, value: 30 } };
    const { events } = runCombat(source, defender, { ...options, maxRounds: 1, policyA: options.policyB });
    expect(events.find(e => e.kind === "rangedAttack")?.dissonance).toMatchObject({ hpLost: 5, st: 4, failed: true });
    expect(events).toContainEqual(expect.objectContaining({ kind: "turnEnd", actorId: "B", round: 1, stanceLockEnded: true }));
    expect(ruleNotes(source, opponent).some(note => note.reason.includes("k6"))).toBe(true);
    expect(maneuverOmission(source.maneuvers[0]!, opponent)).toMatch(/strzału/);
  });

  it("does not roll the save on a miss or on a shot interrupted by stagger", () =>
  {
    const stagger: ManeuverDefinition = { ...stun, castTime: "Natychmiastowa", cost: { castTime: "Natychmiastowa" },
      effects: [{ type: "status", status: "stagger", duration: 1 }] };
    for (const interrupt of [false, true])
    {
      const shooter = { ...archer, precision: { ...archer.precision, value: interrupt ? 30 : -30 } };
      const target = { ...fighter(), maneuvers: interrupt ? [stagger] : [] };
      const { events } = runCombat(target, shooter, { ...options, policyA: scriptedPolicy(["Stop"]), maxRounds: 1 });
      const shot = events.find(e => e.kind === "rangedAttack");
      expect(shot?.hit).toBe(interrupt);
      expect(shot?.dissonance).toBeUndefined();
    }
  });

  it("freezes both stances in Designer and rejects a new field in a historical fight", () =>
  {
    const [subject, rival] = designerExamples();
    const { stance: main, perfectionStance, maneuvers } = fighter(2);
    const a = { ...subject, stance: main, perfectionStance, maneuvers: [...maneuvers, reviewed("flash")] };
    const b = { ...rival, attackKind: "rangedPhysical" as const, maneuvers: [reviewed("dissonanceShot")] };
    const study = runStudy({ subject: a, opponent: b, source: "examples", policyA: "balanced", policyB: "balanced",
      seedStart: 10, count: 8, maxRounds: 6, change: { kind: "protection", delta: 1 } });
    const text = exportStudy({ study, note: "M11.5" });
    expect(exportStudy(replayStudy(text))).toEqual(text);
    for (const rulesVersion of [DUEL_23_RULES_VERSION, "duel-24"])
      expect(canReplay({ a: { ...subject, perfectionStance }, b: rival, rulesVersion,
        seedStart: 10, count: 1, maxRounds: 6 })).toBe(false);
  });
});
