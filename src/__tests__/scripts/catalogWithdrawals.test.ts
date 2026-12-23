import { describe, expect, it } from "vitest";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { availableProactiveManeuvers } from "@/domain/combat-lab/engine/actionEconomy";
import { basicAttackPolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { createRuntime } from "@/domain/combat-lab/engine/CombatState";
import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { reviewWithdrawal } from "../../../scripts/catalog-local/withdrawals";
import { withdrawalDecision } from "../../../scripts/catalog-local/withdrawals-decisions";

const chooseManeuver: ActionPolicy = {
  name: "declare the first available maneuver",
  chooseAction: (_actor, _opponent, options) => options.find(option => option.kind === "maneuver") ?? options[0]!,
};

function flat(id: string, damage = 20)
{
  const offense = makeOffense(id, 0, 0);
  offense.damageBonus.bonus = damage;
  return offense;
}

function source(name: string, grade: number, description: string)
{
  return {
    id: name, name, grade, description, castTime: "Standardowa", cooldown: 0, tags: [], price: 4,
    structuredRequirements: null, replaces: [], effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 9 }, damageType: "zwyczajne" }],
    simulatable: true, unsupportedReason: null,
  };
}

function selected(name: string, grade: number, cooldown: number, reactive = false)
{
  const rank = withdrawalDecision(name, grade);
  if (!rank || rank.decision.category !== "supported") throw new Error("Missing authored rank.");
  const { description, effects } = rank.decision;
  return duelManeuver(toManeuverDefinition({
    id: name, name, grade, description, effects: effectsAuthoringSchema.parse(effects), simulatable: true,
    castTime: reactive ? "Natychmiastowa" : "Standardowa", cooldown, price: 0, tags: [],
  }));
}

describe("catalog withdrawal qualification", () =>
{
  it("fails closed for a mismatched record and an unreviewed variant of an existing rank", () =>
  {
    const before = source("Dzika Furia", 1, "Dodaj osobne 9 obrażeń.");
    const after = { ...before, effects: [], simulatable: false, unsupportedReason: "Wycofany wariant." };
    expect(() => reviewWithdrawal(before, { ...after, id: "another" })).toThrow("matching maneuver records");
    expect(() => reviewWithdrawal(before, { ...after, simulatable: true })).toThrow("true-to-false");
    expect(() => reviewWithdrawal(before, after)).toThrow("reviewed original rank");
  });

  it.each([
    ["Mocne Rozpostarcie Skrzydeł", ["2 do swojej odporności", "końca bieżącej rundy",
      "1 od swojej ustalonej inicjatywy do końca walki", "nową kolejność od następnej rundy"]],
    ["Wężowy Ruch", ["W jednym ataku fizycznym", "siłę krytyka i szansę krytyka o 1", "na kościach obu broni"]],
  ])("records the approved rule but leaves %s manual without a partial effect", (name, clauses) =>
  {
    const entry = withdrawalDecision(name, 1)?.decision;
    expect(entry?.category).toBe("model-gap");
    for (const clause of clauses) expect(entry?.description).toContain(clause);
    expect(entry).not.toHaveProperty("effects");

    const maneuver = duelManeuver(toManeuverDefinition({
      id: name, name, grade: 1, description: entry?.description ?? "", effects: [], simulatable: false,
      unsupportedReason: entry?.reason, castTime: "Standardowa", cooldown: 0, price: 0, tags: [],
    }));
    expect(maneuver).toMatchObject({ simulatable: false, effects: [] });
    expect(availableProactiveManeuvers(createRuntime(makeSnapshot("A", { maneuvers: [maneuver] })))).toEqual([]);
  });

  it.each([
    [1, "ranga wybranej kości minus 2", "np. 3 dla k10"],
    [2, "maksymalnym rozmiarze k20", "np. 5 dla k10"],
    [3, "maksymalnym rozmiarze k30", "np. 5 dla k10"],
  ])("holds Jager rank %i for a chosen die and a penalty to the shot's hit test", (grade, rule, example) =>
  {
    const entry = withdrawalDecision("Jager", grade)?.decision;
    expect(entry?.category).toBe("model-gap");
    expect(entry?.reason).toContain(rule);
    expect(entry?.reason).toContain(example);
    expect(entry?.reason).toContain("do testu trafienia");
    expect(entry).not.toHaveProperty("effects");
  });
});

describe("restored effects in a current duel", () =>
{
  it.each([
    ["Dzika Furia", 1, 3, 2, 1],
    ["Dzika Furia", 2, 3, 3, 1],
    ["Dzika Furia", 3, 3, 4, 2],
    ["Raptowna Napaść", 1, 4, 2, 2],
    ["Raptowna Napaść", 2, 4, 3, 3],
    ["Raptowna Napaść", 3, 4, 4, 4],
    ["Raptowna Napaść", 4, 4, 5, 5],
    ["Raptowna Napaść", 5, 4, 6, 6],
    ["Raptowny Głód", 1, 5, 2, 2],
    ["Raptowny Głód", 2, 5, 3, 2],
    ["Raptowny Głód", 3, 5, 4, 2],
    ["Raptowny Głód", 4, 5, 5, 2],
  ])("applies %s rank %i to one melee hit and charges total reduction until round end",
    (name, grade, cooldown, bonus, reduction) =>
    {
      const maneuver = selected(name, grade, cooldown);
      const a = makeSnapshot("A", {
        offense: flat("A"), defense: makeDefense("armor", { protection: 8 }), maxHp: 200,
        initiativeValue: 30, maneuvers: [maneuver],
      });
      const b = makeSnapshot("B", { offense: flat("B"), defense: makeDefense("resist", { resistance: 4 }), maxHp: 200 });
      const { events } = runCombat(a, b, { seed: 33, maxRounds: 2, policyA: chooseManeuver, policyB: basicAttackPolicy });
      expect(events.filter(event => event.kind === "maneuver")).toMatchObject([{ actorId: "A", maneuverName: name }]);
      expect(events.filter(event => event.kind === "attack")).toMatchObject([
        { actorId: "A", raw: 20 + bonus, resistance: 4, defense: { source: 1 } },
        { actorId: "B", raw: 20, reduction: 8 - reduction, defense: { source: 1, spent: { armor: 8 - reduction, unique: 0 } } },
        { actorId: "A", raw: 20, resistance: 4 },
        { actorId: "B", raw: 20, reduction: 8 },
      ]);
      expect(events.some(event => event.kind === "damage")).toBe(false);
      for (const attackKind of ["rangedPhysical", "rangedMagic"] as const)
        expect(availableProactiveManeuvers(createRuntime({ ...a, attackKind }))).toEqual([]);
    });

  it("retains the declared cost when a reaction interrupts the addition and floors total reduction at zero", () =>
  {
    const counter = toManeuverDefinition({
      id: "counter", name: "Stagger", grade: 1, description: "", price: 0, tags: [], castTime: "Natychmiastowa",
      effects: [{ type: "status", status: "stagger", duration: 1 }],
    });
    const a = makeSnapshot("A", {
      offense: flat("A"), defense: makeDefense("armor", { protection: 2 }), maxHp: 200,
      initiativeValue: 30, maneuvers: [selected("Raptowna Napaść", 5, 4)],
    });
    const b = makeSnapshot("B", { offense: flat("B"), maxHp: 200, maneuvers: [counter] });
    const { events } = runCombat(a, b, { seed: 33, maxRounds: 1, policyA: chooseManeuver, policyB: chooseManeuver });
    expect(events.filter(event => event.kind === "reaction")).toMatchObject([{ actorId: "B", maneuverName: "Stagger" }]);
    expect(events.filter(event => event.kind === "attack")).toMatchObject([
      { actorId: "A", raw: 20, staggered: true },
      { actorId: "B", raw: 20, reduction: 0, dealt: 20 },
    ]);
    expect(events.some(event => event.kind === "damage")).toBe(false);
  });

  it("uses the same one-hit addition after a spell without increasing spell damage", () =>
  {
    const a = {
      ...makeSnapshot("A", { offense: flat("A"), maxHp: 200, precisionValue: 30, initiativeValue: 30,
        maneuvers: [selected("Dzika Furia", 3, 3)] }),
      spells: [{ id: "spell", name: "Spell", offense: flat("spell", 15), costEssence: 0, castTime: "Natychmiastowa" as const }],
    };
    const b = makeSnapshot("B", { offense: flat("B"), maxHp: 200 });
    const spellFirst: ActionPolicy = {
      name: "cast before the melee hit",
      chooseAction: (self, opponent, options) => options.find(option => option.kind === "spell")
        ?? chooseManeuver.chooseAction(self, opponent, options),
    };
    const { events } = runCombat(a, b, { seed: 33, maxRounds: 1, policyA: spellFirst, policyB: basicAttackPolicy });
    expect(events.filter(event => (event.kind === "spellCast" || event.kind === "attack") && event.actorId === "A"))
      .toMatchObject([{ kind: "spellCast", raw: 15 }, { kind: "attack", raw: 24 }]);
  });

  it.each([-30, 30])("gives Wampirzy Instynkt one roll on the triggering hit at defender initiative %i", initiativeValue =>
  {
    const offense = makeOffense("A", 2, 4);
    offense.damageBonus.bonus = 20;
    const a = makeSnapshot("A", { offense, maxHp: 200 });
    const b = makeSnapshot("B", { offense: flat("B"), maxHp: 200, initiativeValue,
      maneuvers: [selected("Wampirzy Instynkt", 1, 0, true)] });
    const { events } = runCombat(a, b, { seed: 33, maxRounds: 2, policyA: basicAttackPolicy, policyB: chooseManeuver });
    const buff = events.find(event => event.kind === "buff");
    if (buff?.kind !== "buff") throw new Error("Missing the reactive buff.");
    expect(events.filter(event => event.kind === "buff")).toEqual([buff]);
    expect(buff).toMatchObject({ targetId: "B", sourceId: "B", roundEnd: true });
    const dodge = buff.rolledDefense?.dodge;
    expect(dodge).toBeGreaterThanOrEqual(1);
    expect(dodge).toBeLessThanOrEqual(8);
    expect(events.filter(event => event.kind === "attack" && event.actorId === "A")).toMatchObject([
      { immunityDice: 1, reduction: dodge, defense: { spent: { dodge } } },
      { immunityDice: 0, reduction: 0 },
    ]);
    expect(events.some(event => event.kind === "damage")).toBe(false);
  });
});
