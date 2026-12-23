import { describe, expect, it } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { defaultStance } from "@/domain/characters/combat/Mode";
import { defaultManeuver } from "@/domain/characters/combat/Maneuver";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { applyActiveBuffProfile } from "@/domain/characters/buffs/applyBuffProfile";
import { groupModeFamilies } from "../../effects/ModeDefinition";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import type { Effect } from "../../effects/Effect";
import { includesAttack, warriorModeRank, type ModeSlot } from "../../effects/warriorModes";
import { COMBAT_RULES_VERSION, DUEL_11_RULES_VERSION, DUEL_13_RULES_VERSION } from "../../persistence/SavedSimulation";
import { reproduceFight } from "../../persistence/reproduceFight";
import { toCombatantSnapshot } from "../CombatantSnapshot";
import { selectMode } from "../selectMode";
import { duelManeuver, ruleNotes } from "../ruleCoverage";
import { scriptedPolicy } from "../ai/policy";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function record(slot: ModeSlot, name: string, grade: number)
{
  const rank = warriorModeRank(slot, name, grade)!;
  return { ...defaultStance, id: name + grade, name, grade, description: rank.text, structuredRequirements: rank.requirements };
}

function selected(slot: ModeSlot, name: string, grade: number)
{
  return selectMode(slot, groupModeFamilies([record(slot, name, grade)], slot)[0]!, grade);
}

const flat = makeOffense("sword", 0, 0);
flat.damageBonus = { amount: 0, grade: 1, bonus: 12, isPhantom: false };
const actor = makeSnapshot("A", { maxHp: 120, offense: flat, initiativeValue: 30 });
const rival = makeSnapshot("B", { maxHp: 120, offense: flat });
const opts = { seed: 33, maxRounds: 1 };

describe("W13 selections from the unassessed warrior library", () =>
{
  it.each([
    ["stance", "Postawa Defensywna", 6], ["stance", "Postawa Ofensywna", 6],
    ["stance", "Postawa Pełna Defensywna", 5], ["stance", "Postawa Fechmistrza", 4],
    ["stance", "Postawa Kruka", 4], ["state", "Defensywny Rytm", 3],
    ["state", "Ostrość Umysłu", 1], ["state", "Wir Walki", 4],
  ] as const)("projects only the reviewed %s family %s through grade %i", (slot, name, max) =>
  {
    for (let grade = 1; grade <= max; grade++)
    {
      const row = record(slot, name, grade);
      const before = JSON.stringify(row);
      const read = (rows: typeof row[], kind: ModeSlot = slot) => groupModeFamilies(rows, kind)[0]!.variantsByGrade[grade];
      expect(read([row])?.length).toBeGreaterThan(0);
      expect(read([row], slot === "stance" ? "state" : "stance")).toEqual([]);
      expect(read([row, row])).toEqual([]);
      expect(read([{ ...row, description: row.description + "?" }])).toEqual([]);
      expect(read([{ ...row, structuredRequirements: [{ kind: "rankless", text: "inne" }] }])).toEqual([]);
      expect(groupModeFamilies([{ ...row, simulatable: false }], slot)[0]!.variantsByGrade[grade]).toEqual([]);
      const authored = [{ type: "heal" as const, amount: { amount: 0, grade: 0, bonus: 1 } }];
      expect(groupModeFamilies([{ ...row, effects: authored }], slot)[0]!.variantsByGrade[grade]).toEqual(authored);
      expect(JSON.stringify(row)).toBe(before);
    }
    expect(warriorModeRank(slot, name, max + 1)).toBeUndefined();
  });

  it("uses only declared modes and keeps manual base totals, ordinary buffs and other bonuses", () =>
  {
    function profile(id: string, bonus: number)
    {
      const p = { ...structuredClone(createDefaultBuffProfile()), id };
      p.defense.parry = bonus;
      return p;
    }
    const character = {
      ...CreateEmptyCharacter({ name: "test", shortName: "T", tags: [], description: "" }),
      defenses: [makeDefense("d", { parry: 5 })], offenses: [flat],
      buffProfiles: [profile("a", 1)], activeBuffProfileIds: ["a"],
      otherModifierProfiles: [profile("o", 2)], activeOtherModifierProfileIds: ["o"],
      stanceModifierProfiles: [profile("s", 3)], activeStanceModifierProfileIds: ["s"],
      stateModifierProfiles: [profile("t", 4)], activeStateModifierProfileIds: ["t"],
    };
    expect(applyActiveBuffProfile(character).defenses[0]!.parry).toBe(15);
    const plain = toCombatantSnapshot(character);
    expect(plain.defenses[0]!.parry).toBe(8);
    expect(toCombatantSnapshot(character, { overrideActiveBuffProfileIds: [] }).defenses[0]!.parry).toBe(7);
    const state = selected("state", "Defensywny Rytm", 2);
    for (const usesShield of [undefined, true, false])
    {
      const fighter = toCombatantSnapshot(character, { state, usesShield });
      expect(ruleNotes(fighter).some(note => note.reason.includes("bez tarczy"))).toBe(usesShield !== false);
      const hit = runCombat(actor, fighter, opts).events.find(e => e.kind === "attack");
      expect(hit).toMatchObject({ defense: { spent: { parry: usesShield === false ? 10 : 8 } } });
    }
    expect(applyActiveBuffProfile(character).defenses[0]!.parry).toBe(15);
  });

  it("blocks even a nested untagged damaging maneuver but still allows defense", () =>
  {
    const stance = selected("stance", "Postawa Pełna Defensywna", 2);
    const attack = toManeuverDefinition({ ...defaultManeuver, name: "uderz", id: "m",
      effects: [{ type: "chance", chance: 1, then: [
        { type: "damage", damage: { amount: 0, grade: 1, bonus: 6 }, damageType: "zwyczajne" },
      ] }] });
    const guard = toManeuverDefinition({ ...defaultManeuver, name: "obroń", id: "r", castTime: "Natychmiastowa",
      effects: [{ type: "stat", mode: "self", parry: 4, duration: 1 }] });
    const a = { ...actor, stance, maneuvers: [attack, guard] };
    const attempt = runCombat(a, rival, { ...opts, policyA: scriptedPolicy(["uderz"]) });
    expect(attempt.events.some(e => e.kind === "maneuver" || e.kind === "damage")).toBe(false);
    const { events } = runCombat(a, rival, { ...opts, policyA: scriptedPolicy(["obroń"]) });
    expect(events.filter(e => e.kind === "attack")).toMatchObject([{ actorId: "B", dealt: 3 }]);
    expect(events.some(e => e.kind === "reaction")).toBe(true);
  });

  const hostileEffects: Effect[] = [
    { type: "control", control: "stun", duration: 1 },
    { type: "status", status: "stun", duration: 1 },
  ];

  it.each(hostileEffects)("blocks an untagged maneuver with a nested hostile $type effect under Full Defensive", effect =>
  {
    const stance = selected("stance", "Postawa Pełna Defensywna", 1);
    const maneuver = toManeuverDefinition({
      ...defaultManeuver, name: "oszołom", id: "hostile", tags: [],
      effects: [{ type: "chance", chance: 100, then: [effect] }],
    });
    const a = { ...actor, stance, maneuvers: [maneuver] };
    const config = {
      a, b: rival, rulesVersion: COMBAT_RULES_VERSION, count: 1, seedStart: 7, maxRounds: 1,
      policyA: { name: "scripted" as const, sequence: [maneuver.name] },
    };
    const current = reproduceFight(config, 7);
    const legacy = reproduceFight({ ...config, rulesVersion: DUEL_13_RULES_VERSION }, 7);

    expect(current.events.some(e => e.kind === "maneuver")).toBe(false);
    expect(current.events.filter(e => e.kind === "attack")).toMatchObject([{ actorId: "B" }]);
    expect(legacy.events.filter(e => e.kind === "maneuver")).toMatchObject([{ maneuverId: maneuver.id }]);
    expect(legacy.events).toContainEqual({ kind: "pass", actorId: "B", reason: "controlled" });
  });

  it("blocks an opponent penalty under full defense from duel-17 while preserving duel-16", () =>
  {
    const stance = selected("stance", "Postawa Pełna Defensywna", 1);
    const maneuver = toManeuverDefinition({
      ...defaultManeuver, name: "Popielny Dech", id: "breath", tags: [],
      effects: [{ type: "save", who: "target", pool: { pool: [{ anyOf: [{ group: "attributes", key: "reflex" }] }] },
        st: 7, onFail: [{ type: "stat", mode: "target", reductionBonus: -2, physicalDamage: -2, duration: 1, roundEnd: true }] }],
    });
    const config = {
      a: { ...actor, stance, maneuvers: [maneuver] }, b: rival, rulesVersion: COMBAT_RULES_VERSION, count: 1,
      seedStart: 7, maxRounds: 1, policyA: { name: "scripted", sequence: [maneuver.name] },
    };
    expect(reproduceFight(config, 7).events.some(e => e.kind === "maneuver" || e.kind === "saveTest")).toBe(false);
    expect(reproduceFight({ ...config, rulesVersion: "duel-16" }, 7).events.some(e => e.kind === "saveTest")).toBe(true);
    expect(includesAttack([{ type: "stat", mode: "self", duration: 1, physicalDamage: -2, dodge: 3 }])).toBe(false);
    expect(includesAttack([{ type: "save", who: "self", st: 8, pool: { pool: [] },
      onFail: [{ type: "stat", mode: "target", duration: 1, reductionBonus: -3 }] }])).toBe(false);
  });

  it("allows a defensive maneuver with self-targeted control or status consequences", () =>
  {
    expect(includesAttack([
      { type: "save", who: "self", pool: { pool: [] }, st: 3, onFail: hostileEffects },
      { type: "contested", onWinTarget: "self", attacker: { pool: [] }, defender: { pool: [] }, onWin: hostileEffects },
    ])).toBe(false);
  });

  it("queues Akumulacja for the next rounds and leaves historical logs unchanged", () =>
  {
    const source = { ...defaultManeuver, id: "acc", name: "Akumulacja Postaw", grade: 2, cooldown: 6,
      description: "W kolejnych trzech rundach podnosisz rangę postaw o 1." };
    const maneuver = duelManeuver(toManeuverDefinition(source));
    expect(maneuver.effects).toEqual([{ type: "stanceRank", target: "stance", delta: 1, duration: 3 }]);
    expect(duelManeuver(toManeuverDefinition({ ...source, cooldown: 5 })).effects).toEqual([]);
    const ranks = [1, 2].map(grade => record("stance", "Postawa Ofensywna", grade));
    const stance = selectMode("stance", groupModeFamilies(ranks, "stance")[0]!, 1);
    const a = { ...actor, stance, maneuvers: [maneuver], state: selected("state", "Ostrość Umysłu", 1) };
    const config = { a, b: rival, rulesVersion: COMBAT_RULES_VERSION, count: 1, seedStart: 10, maxRounds: 5,
      policyA: { name: "scripted", sequence: [source.name] } };
    const log = reproduceFight(config, 10);
    expect(log.events.filter(e => e.kind === "attack" && e.actorId === "A")).toMatchObject(
      [15, 16, 16, 16, 15].map(raw => ({ raw })));
    expect(reproduceFight(JSON.parse(JSON.stringify(config)), 10)).toEqual(log);
    const old = reproduceFight({ ...config, rulesVersion: DUEL_11_RULES_VERSION }, 10);
    expect(old.events.some(e => e.kind === "modeLifecycle" || "modeSource" in e)).toBe(false);
    expect(old.events.filter(e => e.kind === "attack" && e.actorId === "A")).toMatchObject(
      [15, 16, 16, 15, 15].map(raw => ({ raw })));
  });
});
