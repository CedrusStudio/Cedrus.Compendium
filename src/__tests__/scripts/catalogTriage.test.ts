import { describe, expect, it } from "vitest";
import { reviewCatalogManeuver, readCatalogManeuver } from "../../../scripts/catalog-local/maneuvers";
import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import { triageManeuver } from "../../../scripts/catalog-local/triage";
import { availableProactiveManeuvers, availableReactiveManeuvers } from "@/domain/combat-lab/engine/actionEconomy";
import { applyEffects } from "@/domain/combat-lab/engine/applyEffect";
import { basicAttackPolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { CombatLogBuilder } from "@/domain/combat-lab/engine/CombatLog";
import { createRuntime } from "@/domain/combat-lab/engine/CombatState";
import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";

function source(name: string, description: string, context: Record<string, unknown> = {})
{
  return {
    id: "fixture", name, description, grade: 1, price: 0, cooldown: 0, castTime: "Natychmiastowa",
    replaces: [], structuredRequirements: null, effects: null, simulatable: null, unsupportedReason: null,
    tags: [], ...context,
  };
}

it("recognizes reviewed M6 wording without changing the rank or expanding the frozen triage", () => {
  const name = "Błyskawiczny Chwyt Za Nadgarstwek";
  const wording = m6EditorialWording("Maneuver", name, 1)!;
  const row = source(name, wording.revised, {
    price: 6, cooldown: 6, castTime: "Nadnatychmiastowa",
    tags: ["samotny-oręż", "fechtunek", "fortel", "widmowy", "ofensywa"],
  });
  expect(triageManeuver(row)).toMatchObject({ category: "model-gap", patch: {} });
  expect(triageManeuver(row)).toEqual(triageManeuver({ ...row, description: wording.m5 }));
  expect(triageManeuver({ ...row, description: wording.revised + "!" }).category).toBe("outside-review");
  expect(triageManeuver({ ...row, cooldown: 5 }).category).toBe("outside-review");
});

function ash(grade: number)
{
  return source("Popielny Dech",
    `Test Refleksu o ST = ${grade + 6}. Nieudany powoduje kare −${grade + 1} redukcji i −${grade + 1} obrażenia.`,
    { grade, price: 6, cooldown: 5, castTime: "Standardowa", tags: ["nieumarli"] });
}

const basilisk = source("Zmysły Bazyliszka", "Dodaj 4 uniki na 2 rundy.", { tags: ["potwory", "defensywa"] });

function qualified(row: Record<string, unknown>)
{
  const result = triageManeuver(row);
  expect(result.category).toBe("supported");
  const definition = readCatalogManeuver({ ...row, ...result.patch }).definition;
  return duelManeuver(definition);
}

function flat(id: string, amount: number)
{
  const result = makeOffense(id, 0, 0);
  result.damageBonus.bonus = amount;
  return result;
}

const declareManeuver: ActionPolicy = {
  name: "declare an available maneuver",
  chooseAction: (_self, _opponent, options) => options.find(option => option.kind === "maneuver") ?? options[0]!,
};

describe("offline maneuver qualification", () =>
{
  it("only authors a complete mapping for the reviewed wording and context, with no second patch", () =>
  {
    const row = ash(1);
    const { category, patch } = triageManeuver(row);
    expect(category).toBe("supported");
    expect(patch.description).toEqual(expect.stringContaining("wynik jest niższy od ST"));
    expect(Object.keys(patch).sort()).toEqual(["description", "effects", "simulatable"]);
    const revised = { ...row, ...patch };
    expect(reviewCatalogManeuver(revised).patch).toEqual({});
    expect(triageManeuver(revised)).toEqual({ category, reason: expect.any(String), patch: {} });

    for (const altered of [
      { ...row, name: "Inny oddech" },
      { ...row, description: row.description + " Tylko przeciw szarży." },
      { ...row, cooldown: 4 },
      { ...row, castTime: "Natychmiastowa" },
      { ...row, tags: [] },
      { ...row, effects: [{ type: "stat", mode: "self", duration: 1, resistance: 7 }] },
      { ...row, simulatable: false, unsupportedReason: "wcześniejsza decyzja" },
      { ...row, simulatable: true, effects: undefined },
    ])
      expect(triageManeuver(altered)).toMatchObject({ category: "outside-review", patch: {} });
  });

  it("records the charge dependency and the opponent's choice without automating either", () =>
  {
    const charge = source("Dzicza Szarża", "Dodaj kość obrażeń 1k12.",
      { price: 3, castTime: "Standardowa", tags: ["zwierzęta", "potwory", "ofensywa"] });
    const evade = [1, 2].map(grade => source("Uskok Drapieżnika",
      `Udany test sporny Refleksu kontra Refleks/Fechtunek/Fortel powoduje dodanie ${grade + 1} niewrażliwości.`,
      { grade, price: 9, tags: ["zwierzęta", "potwory", "defensywa", "zręczność"] }));
    const rows = [charge, ...evade];
    const decisions = rows.map(triageManeuver);
    expect(decisions.map(decision => decision.category)).toEqual(["scope-excluded", "model-gap", "model-gap"]);
    expect(decisions[0]?.patch).toEqual({ description: expect.stringContaining("w szarży") });
    expect(decisions.slice(1).map(decision => decision.patch)).toEqual([
      { description: expect.stringContaining("Przeciwnik przed rzutem wybiera") },
      { description: expect.stringContaining("dodaj 3 do swojej niewrażliwości") },
    ]);

    const maneuvers = rows.map((row, i) => {
      const proposed = { ...row, ...decisions[i]?.patch };
      expect(triageManeuver(proposed).patch).toEqual({});
      return duelManeuver(readCatalogManeuver(proposed).definition);
    });
    const fighter = createRuntime(makeSnapshot("fighter", { maneuvers }));
    expect(availableProactiveManeuvers(fighter)).toEqual([]);
    expect(availableReactiveManeuvers(fighter)).toEqual([]);
  });
});

describe("qualified maneuver behavior in the duel", () =>
{
  it.each([1, 2])("Popielny Dech rank %i protects the defender on an exact tie", grade =>
  {
    const threshold = grade + 6;
    const source = createRuntime(makeSnapshot("source"));
    const target = createRuntime(makeSnapshot("target", { attributes: {
      reflex: { grade: 1, value: threshold - 1, bonus: 0, testBonus: 0 },
    } }));
    const log = new CombatLogBuilder(1);
    applyEffects(qualified(ash(grade)).effects, source, target, { log, random: () => 0 });
    expect(log.build().events).toEqual([expect.objectContaining({
      kind: "saveTest", targetId: "target", roll: threshold, st: threshold, failed: false,
    })]);
    expect(target.activeBuffs).toEqual([]);
  });

  it.each([[1, "melee"], [2, "rangedPhysical"]] as const)(
    "Popielny Dech rank %i changes shared reduction and a %s hit, then expires",
    (grade, attackKind) =>
    {
      const a = makeSnapshot("A", { maxHp: 200, offense: flat("A", 20), initiativeValue: 30, maneuvers: [qualified(ash(grade))] });
      const runtime = createRuntime(a);
      expect(availableProactiveManeuvers(runtime)).toHaveLength(1);
      expect(availableReactiveManeuvers(runtime, "zwyczajne")).toEqual([]);
      const b = {
        ...makeSnapshot("B", { maxHp: 200, attackKind, offense: flat("B", 13), precisionValue: 30,
          defense: makeDefense("armor", { protection: 6 }),
          attributes: { reflex: { grade: 1, value: 0, bonus: 0, testBonus: 0 } },
        }),
        spells: [{ id: "spell", name: "Spell", offense: flat("spell", 20), castTime: "Natychmiastowa" as const, costEssence: 0, cooldown: 1 }],
      };
      const spellFirst: ActionPolicy = {
        name: "cast a spell separately before the physical attack",
        chooseAction: (_self, _opponent, options) => options.find(option => option.kind === "spell") ?? options[0]!,
      };
      const log = runCombat(a, b, { seed: 33, maxRounds: 2, policyA: declareManeuver, policyB: spellFirst });
      const events = log.events;
      const penalty = grade + 1;
      expect(events.filter(event => event.kind === "saveTest")).toEqual([
        expect.objectContaining({ targetId: "B", st: grade + 6, failed: true }),
      ]);
      expect(events.flatMap(event => event.kind === "attack" && event.actorId === "A" ? [event.reduction] : []))
        .toEqual([6 - penalty, 6]);
      expect(events.flatMap(event => (event.kind === "attack" || event.kind === "rangedAttack") && event.actorId === "B" ? [event.raw] : []))
        .toEqual([13 - penalty, 13]);
      expect(events.flatMap(event => event.kind === "spellCast" && event.actorId === "B" ? [event.raw] : [])).toEqual([20, 20]);
      expect(events.some(event => event.kind === "damage")).toBe(false);
    },
  );

  it("Zmysły Bazyliszka adds Dodge from the triggering blow through the following round", () =>
  {
    const a = makeSnapshot("A", { offense: flat("A", 14), maxHp: 200, initiativeValue: 30 });
    const b = makeSnapshot("B", { offense: flat("B", 0), maxHp: 200, maneuvers: [qualified(basilisk)] });
    const runtime = createRuntime(b);
    expect(availableProactiveManeuvers(runtime)).toEqual([]);
    expect(availableReactiveManeuvers(runtime, "zwyczajne")).toHaveLength(1);
    const events = runCombat(a, b, { seed: 33, maxRounds: 3, policyA: basicAttackPolicy, policyB: declareManeuver }).events;
    expect(events.flatMap(event => event.kind === "attack" && event.actorId === "A" ? [event.defense?.spent.dodge] : []))
      .toEqual([4, 4, 0]);
    expect(events.filter(event => event.kind === "reaction")).toHaveLength(1);
    expect(events.some(event => event.kind === "damage")).toBe(false);
  });
});
