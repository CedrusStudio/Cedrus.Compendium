import { describe, expect, it } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { defaultPerk } from "@/domain/characters/Perk";
import { readEventPerks } from "@/domain/characters/combat/complexRules";
import { availableActions, availableStanceChanges } from "../actionEconomy";
import { createRuntime } from "../CombatState";
import { toCombatantSnapshot } from "../CombatantSnapshot";
import { groupModeFamilies } from "../../effects/ModeDefinition";
import { computeSynergy } from "../../analysis/synergy";
import { COMBAT_RULES_VERSION } from "../../persistence/SavedSimulation";
import { reproduceFight } from "../../persistence/reproduceFight";
import { runCombat } from "../runCombat";
import { ruleNotes } from "../ruleCoverage";
import { selectMode } from "../selectMode";
import { makeOffense, makeSnapshot } from "./engineFixtures";
import { basicAttackPolicy, type ActionPolicy } from "../ai/policy";

const blank = CreateEmptyCharacter({ name: "A", shortName: "A", tags: [], description: "" });
const flat = { ...makeOffense("sword", 0, 0), damageBonus: { amount: 0, bonus: 10, grade: 1, isPhantom: false } };
const defender = makeSnapshot("B", { offense: flat, maxHp: 100, initiativeValue: 30 });
const riposte = { ...defaultPerk, name: "Riposta", id: "p", grade: 1,
  description: "Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje 1dmg na następną turę przeciw temu przeciwnikowi." };
const warlord = (grade: number, high: number, low: number) => ({
  ...defaultPerk, id: "m" + grade, name: "Postawa Wojmistrza", grade,
  description: grade === 1 ? "Dodaje 1 obrażenie i 1 redukcji."
    : `Dodaje ${high} obrażeń i ${low} redukcji lub ${high} redukcji i ${low} obrażeń. Ustalane przed wejściem w postawę.`,
});
const grades = [[1, 1, 1], [2, 2, 1], [3, 3, 2], [4, 4, 3], [5, 6, 5]] as const;
const family = groupModeFamilies(grades.map(([grade, high, low]) => warlord(grade, high, low)))[0]!;

describe("complex duels", () => {
  it.each([true, false])("keeps an unusable stance out of the action list (disabled %s)", disabled => {
    const rank = { ...defaultPerk, name: "Incomplete", id: "empty", grade: 1,
      simulatable: !disabled, effects: [] };
    const mode = selectMode("stance", groupModeFamilies([rank])[0]!, 1);
    const original = JSON.stringify(mode);
    const snapshot = toCombatantSnapshot({ ...blank, maneuvers: [] }, { stanceOptions: [mode] });
    expect(availableStanceChanges(createRuntime(snapshot))).toEqual([]);
    expect(ruleNotes(snapshot)).toContainEqual(expect.objectContaining({ name: rank.name, support: "manual" }));
    expect(JSON.stringify(mode)).toBe(original);
  });

  it.each(grades)("freezes a single Warlord variant for grade %i before initiative", (grade, high, low) => {
    for (const choice of ["attack", "defense"] as const) {
      const stance = selectMode("stance", family, grade, grade === 1 ? undefined : choice);
      const a = { ...makeSnapshot("A", { offense: flat, maxHp: 100 }), stance };
      const { events } = runCombat(a, defender, { seed: 110, maxRounds: 2 });
      const bonus = choice === "attack" ? high : low;
      const reduction = choice === "attack" ? low : high;
      expect(events.filter(e => e.kind === "attack" && e.actorId === "A")).toMatchObject([
        { raw: 10 + bonus }, { raw: 10 + bonus },
      ]);
      expect(events.filter(e => e.kind === "attack" && e.actorId === "B")).toMatchObject([
        { dealt: 10 - reduction, defense: { spent: { unique: reduction } } },
        { dealt: 10 - reduction, defense: { spent: { unique: reduction } } },
      ]);
      const config = { a, b: defender, rulesVersion: COMBAT_RULES_VERSION, count: 1, seedStart: 110, maxRounds: 2 };
      expect(reproduceFight(JSON.parse(JSON.stringify(config)), 110).events).toEqual(events);
    }
  });

  it("does not grant a default variant, a stale rank, a disabled rank or duplicate rank", () => {
    expect(selectMode("stance", family, 3).variantsByGrade[3]).toEqual([]);
    const grade = warlord(3, 3, 2);
    for (const ranks of [[{ ...grade, description: "Unrelated" }], [{ ...grade, simulatable: false }], [grade, grade]]) {
      const mode = selectMode("stance", groupModeFamilies(ranks)[0]!, 3, "attack");
      expect(mode.review?.support).toBe("manual");
      expect(mode.variantsByGrade[3]).toEqual([]);
    }
  });

  it("uses the rank-I upgrade preference and accepts a separately chosen Warlord re-entry", () => {
    const stance = selectMode("stance", family, 1, "defense");
    const reentry = selectMode("stance", family, 2, "attack");
    const other = { name: "Other", baseGrade: 1, variantsByGrade: {
      1: [{ type: "stat", mode: "self", duration: 1, damage: 1 }],
      2: [{ type: "stat", mode: "self", duration: 1, damage: 4 }],
    } } as const;
    const accumulate = { ...defaultPerk, id: "rank", name: "Rank", castTime: "Standardowa" as const, cooldown: 0,
      effects: [{ type: "stanceRank", target: "stance", delta: 1, duration: 2 } as const], hardRequirements: [],
      cost: { castTime: "Standardowa" as const } };
    const a = { ...makeSnapshot("A", { offense: flat, maxHp: 120, maneuvers: [accumulate] }),
      stance, stanceOptions: [reentry, { ...other, variantsByGrade: { 1: [...other.variantsByGrade[1]], 2: [...other.variantsByGrade[2]] } }] };
    let declarations = 0;
    const policy: ActionPolicy = {
      name: "leave in round three and re-enter in round five",
      chooseAction(self, opponent, options) {
        const change = options.find(action => action.kind === "stanceChange");
        if (change && [3, 5].includes(++declarations)) return change;
        return options.find(action => action.kind === "maneuver") ?? basicAttackPolicy.chooseAction(self, opponent, options);
      },
    };
    const { events } = runCombat(a, defender, { seed: 110, maxRounds: 5, policyA: policy });
    expect(events.filter(event => event.kind === "attack" && event.actorId === "A")).toMatchObject([
      { raw: 11, attackModifiers: [{ source: { grade: 1 }, values: { damage: 1 } }] },
      { raw: 11, attackModifiers: [{ source: { grade: 2, choice: "defense" }, values: { damage: 1 } }] },
      { raw: 14, attackModifiers: [{ source: { grade: 2, name: "Other" }, values: { damage: 4 } }] },
      { raw: 11, attackModifiers: [{ source: { grade: 1, name: "Other" }, values: { damage: 1 } }] },
      { raw: 12, attackModifiers: [{ source: { grade: 2, choice: "attack" }, values: { damage: 2 } }] },
    ]);
    expect(events.filter(event => event.kind === "attack" && event.actorId === "B")).toMatchObject([
      { dealt: 9 }, { dealt: 8 }, { dealt: 10 }, { dealt: 10 }, { dealt: 9 },
    ]);
    expect(events).toContainEqual(expect.objectContaining({ kind: "modeLifecycle", change: "rankExpired",
      modeSource: expect.objectContaining({ name: "Other", grade: 1 }) }));
  });

  it("blocks misleading attack and pack projections, preserving the original sheet and a real action", () => {
    const names = ["Jager", "Stadne Wycie", "Wezwanie Do Natarcia", "Manifestacja Hir'er'deno", "Real"];
    const maneuvers = names.map(name => ({
      ...defaultPerk, id: name, name, castTime: "Standardowa" as const, cooldown: 0, simulatable: true,
      effects: [{ type: "stat" as const, mode: "self" as const, duration: 1, resistance: 1 }],
    }));
    const character = { ...blank, maneuvers };
    const snapshot = toCombatantSnapshot(character);
    const actions = availableActions(createRuntime(snapshot));
    expect(actions.filter(a => a.kind === "maneuver").map(a => a.maneuver.name)).toEqual(["Real"]);
    expect(maneuvers.map(m => m.effects.length)).toEqual([1, 1, 1, 1, 1]);
    expect(ruleNotes(snapshot).map(n => n.area)).toEqual(["variant", "group", "group", "group"]);
    expect(computeSynergy(snapshot, defender, { count: 3 }).elements.map(e => e.name)).toEqual(["Real"]);
  });

  it("does not turn a single-target cover shortcut into a simulated wall", () => {
    const wall = { ...defaultPerk, id: "w", grade: 3, name: "Ściana z tarcz",
      effects: [{ type: "stat" as const, mode: "self" as const, duration: 1, block: 6 }] };
    const stance = selectMode("stance", groupModeFamilies([wall])[0]!, 3);
    const a = { ...makeSnapshot("A"), stance };
    expect(stance.variantsByGrade[3]).toEqual([]);
    expect(availableStanceChanges(createRuntime({ ...makeSnapshot("C"), stanceOptions: [stance] }))).toEqual([]);
    expect(ruleNotes(a)).toMatchObject([{ area: "cover", support: "manual" }]);
    expect(computeSynergy(a, defender, { count: 2 }).elements).toEqual([]);
  });

  it("separates a reviewed event perk from an absent opposing test and from text drift", () => {
    const snapshot = toCombatantSnapshot({ ...blank, maneuvers: [], perks: [riposte] });
    expect(snapshot.riposte).toBe(1);
    expect(ruleNotes(snapshot, defender)).toMatchObject([{ area: "opponent", support: "manual" }]);
    expect(readEventPerks([{ ...riposte, description: "Reminder only" }]).ranks).toEqual({});
    expect(readEventPerks([{ ...riposte, grade: 2 }]).ranks).toEqual({});
    expect(readEventPerks([{ ...riposte, grade: 4 }]).ranks).toEqual({});
    expect(readEventPerks([riposte, riposte]).ranks.riposte).toBe(1);
  });
});
