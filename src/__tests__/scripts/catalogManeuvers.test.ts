import { describe, expect, it } from "vitest";
import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import { availableProactiveManeuvers } from "@/domain/combat-lab/engine/actionEconomy";
import { basicAttackPolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { createRuntime } from "@/domain/combat-lab/engine/CombatState";
import { graspingClawsDescription } from "@/domain/combat-lab/engine/graspingClaws";
import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { canReplay, reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { COMBAT_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { timingCorrections } from "@/domain/data-quality/timingChange";
import { maneuverPatch, maneuverProjection, readCatalogManeuver } from "../../../scripts/catalog-local/maneuvers";

function source(name: string, description: string, changes: Record<string, unknown> = {})
{
  return {
    id: name, name, grade: 1, description, castTime: "Standardowa", cooldown: 0, tags: [], price: 4,
    structuredRequirements: null, replaces: [], effects: null, simulatable: null, unsupportedReason: null, ...changes,
  };
}

function patch(row: Record<string, unknown>)
{
  return { ...row, ...maneuverPatch(row) };
}

function flat(id: string, damage: number)
{
  const offense = makeOffense(id, 0, 0);
  offense.damageBonus.bonus = damage;
  return offense;
}

const attackPolicy: ActionPolicy = {
  name: "declare the first available maneuver and attack",
  chooseAction: (_actor, _opponent, options) => options.find(option => option.kind === "maneuver") ?? options[0]!,
};

describe("offline catalog maneuver proposals", () =>
{
  it("uses the same winning tests for both wrist grabs and retains Nadgarstwek's separate identity", () =>
  {
    const name = "Błyskawiczny Chwyt Za Nadgarstwek";
    const { original, m5, revised } = m6EditorialWording("Maneuver", name, 1)!;
    const common = timingCorrections.find(correction => correction.name === "Błyskawiczny Chwyt Za Nadgarstki")!;
    expect(revised).toBe(common.description);
    for (const description of [original, m5])
    {
      const row = source(name, description, { id: "nadgarstwek", castTime: common.castTime, tags: ["Kombinacja"] });
      expect(maneuverPatch(row)).toEqual({ description: revised });
      expect(maneuverPatch({ ...row, description: revised })).toEqual({});
    }
  });

  it.each([[1, 5], [2, 7], [3, 9]])("preserves Wyrok Dualisty rank %i's marker cap and activation field", (grade, cap) =>
  {
    const name = "Wyrok Dualisty";
    const { original, m5 } = m6EditorialWording("Maneuver", name, grade)!;
    const revised = `Podczas ataku dodaj celowi jeden znacznik za każdą skierowaną w niego kość broni. Akcję zużywasz dopiero przy aktywacji znaczników. Zadaj wtedy celowi po 1 obrażeniu za każdy znacznik, maksymalnie ${cap} obrażeń.`;
    for (const description of [original, m5])
    {
      const row = source(name, description, { grade, castTime: "Natychmiastowa" });
      expect(maneuverPatch(row)).toEqual({ description: revised });
      expect(maneuverPatch({ ...row, description: revised })).toEqual({});
    }
  });

  it("normalizes a complex description without changing its condition, numbers, damage type or duration", () =>
  {
    const row = source("Próba", " \tJeżeli zadano obrażenia, test Refleksu vs   Fortel o ST=7. Dodaje 1k 6w śmiertelnych obrażeń na 3 tury ");
    const proposed = maneuverPatch(row);
    expect(proposed).toEqual({ description: "Jeśli zadano obrażenia, test Refleksu kontra Fortel o ST = 7. Dodaje 1k6w śmiertelnych obrażeń na 3 tury." });
    expect(maneuverPatch({ ...row, ...proposed })).toEqual({});
    expect(row.description).toMatch(/^\s+Jeżeli/);
  });

  it("maps a complete self-defense modifier to its actual pool and round boundary", () =>
  {
    const row = source("Hityna", "Odejmuje 1 niewrażliwości, Dodaje 12 redukcji.", { castTime: "Natychmiastowa" });
    const updated = patch(row);
    expect(updated).toMatchObject({
      name: row.name, price: row.price, cooldown: row.cooldown, tags: row.tags,
      effects: [{ type: "stat", mode: "self", duration: 1, roundEnd: true, immunity: -1, reductionBonus: 12 }],
      simulatable: true, unsupportedReason: null,
    });
    expect(maneuverPatch(updated)).toEqual({});
  });

  it.each([
    "Dodaje 3 parowania tylko przeciw jednemu wrogowi.",
    "Dodaje 3 odporności na następną rundę.",
    "Zadaje 3 obrażenia.",
    "Dodaje 2 uników na 3 rundy.",
  ])("does not turn a partial instruction into an unconditional effect for %s", description =>
  {
    const changes = maneuverPatch(source("Wariant", description));
    expect(changes).not.toHaveProperty("effects");
    expect(changes).not.toHaveProperty("simulatable");
  });

  it("withdraws the incomplete single-hit shield mapping and keeps its resource cost in prose", () =>
  {
    const row = source("Diabelska Egida", "Dodaje 1 niewrażliwości na jeden atak. 10e.", {
      castTime: "Natychmiastowa", cooldown: 1, simulatable: true,
      effects: [{ type: "stat", mode: "self", duration: 1, immunity: 1 }],
    });
    const proposed = maneuverPatch(row);
    expect(proposed).toMatchObject({
      description: expect.stringContaining("10 esencji"),
      effects: [], simulatable: false, unsupportedReason: expect.stringContaining("10 esencji"),
    });
    expect(maneuverPatch({ ...row, ...proposed })).toEqual({});
  });

  it("preserves the reviewed warrior projection when it edits only the description", () =>
  {
    const row = source("Odwet", "Dodaje +1 do obrażeń ataku wymierzonego w osobę, która zadała obrażenia podmiotowi (po redukcji).", {
      cooldown: 3,
    });
    const proposed = maneuverPatch(row);
    expect(Object.keys(proposed)).toEqual(["description"]);
    const baseline = maneuverProjection(readCatalogManeuver(row).definition);
    expect(baseline.marker).toBe("revenge");
    expect(maneuverProjection(readCatalogManeuver({ ...row, ...proposed }).definition)).toEqual(baseline);
  });
});

describe("reviewed catalog effect resolution", () =>
{
  it("refreshes Eteryczność without stacking and expires from the shared round boundary", () =>
  {
    const original = (grade: number, rounds: number) => source("Eteryczność", "Dodaje 3 odporności na " + rounds + " rundy.", {
      id: "ethereal-" + grade, grade, castTime: "Natychmiastowa", cooldown: grade === 5 ? 5 : 4, simulatable: true,
      effects: [{ type: "stat", mode: "self", duration: 1, resistance: 3 }],
    });
    const selected = [original(4, 2), original(5, 3)].map(row => readCatalogManeuver(patch(row)).definition);
    expect(selected.map(maneuver => maneuver.effects)).toMatchObject([
      [{ roundsIncludingCurrent: true, duration: 2, refreshGroup: "ethereality" }],
      [{ roundsIncludingCurrent: true, duration: 3, refreshGroup: "ethereality" }],
    ]);
    const a = makeSnapshot("A", { offense: flat("blade", 20), maxHp: 200, initiativeValue: 30 });
    const b = makeSnapshot("B", { offense: flat("return", 0), maxHp: 200, maneuvers: selected });
    const reactOncePerRank: ActionPolicy = {
      name: "declare each rank only once",
      chooseAction: (self, _opponent, options) => options.find(option => option.kind === "maneuver" &&
        !self.actions.some(action => action !== "end" && action.kind === "maneuver" && action.id === option.maneuver.id))
        ?? options[0]!,
    };
    const log = runCombat(a, b, { seed: 33, maxRounds: 5, policyA: basicAttackPolicy, policyB: reactOncePerRank });
    expect(log.events.flatMap(event => event.kind === "attack" && event.actorId === "A" ? [event.resistance] : []))
      .toEqual([3, 3, 3, 3, 0]);
  });

  it("charges Raptowny Uskok after a separate spell only against the physical hit", () =>
  {
    const row = source("Raptowny Uskok", "Dodaje 2 uników, -2 dmg.", {
      cooldown: 5, simulatable: true, effects: [{ type: "stat", mode: "self", duration: 1, dodge: 2 }],
    });
    const selected = readCatalogManeuver(patch(row)).definition;
    expect(selected.effects).toMatchObject([{ dodge: 2, physicalDamage: -2, roundEnd: true }]);
    const a = {
      ...makeSnapshot("A", { offense: flat("blade", 12), maxHp: 200, initiativeValue: 30, precisionValue: 30, maneuvers: [selected] }),
      spells: [{ id: "spell", name: "Spell", offense: flat("spell", 20), costEssence: 0, castTime: "Natychmiastowa" as const }],
    };
    const b = makeSnapshot("B", { offense: flat("return", 0), maxHp: 200, defense: makeDefense("no-guard") });
    const spellFirst: ActionPolicy = {
      name: "activate the maneuver and choose the spell before the melee hit",
      chooseAction: (self, opponent, options) => options.find(option => option.kind === "spell")
        ?? attackPolicy.chooseAction(self, opponent, options),
    };
    const log = runCombat(a, b, { seed: 33, maxRounds: 1, policyA: spellFirst, policyB: basicAttackPolicy });
    expect(log.events.flatMap(event => (event.kind === "attack" || event.kind === "spellCast") && event.actorId === "A"
      ? [event.raw] : [])).toEqual([20, 10]);
  });
});

describe("materialized claws", () =>
{
  const rawClaws = source("Chwytne Szpony", "Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.", {
    cooldown: 3, simulatable: true,
    structuredRequirements: [{ kind: "ranked", group: "equipment", targetKey: "weapon.szpony", value: 1 }],
    effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 1 }, damageType: "zwyczajne" }],
  });
  const marker = { type: "roll", modifier: "meleeDamage", profileDice: "claws" } as const;

  it("authors precisely one dynamic addition, with no legacy separate damage", () =>
  {
    const revised = patch(rawClaws);
    expect(revised).toMatchObject({ description: graspingClawsDescription, effects: [marker], simulatable: true });
    expect(maneuverPatch(revised)).toEqual({});
    expect(effectsAuthoringSchema.parse([marker])).toEqual([marker]);
    expect(effectsAuthoringSchema.safeParse([{ ...marker, bonus: 1 }]).success).toBe(false);
    expect(effectsAuthoringSchema.safeParse([{ ...marker, grade: 1 }]).success).toBe(false);
    expect(effectsAuthoringSchema.safeParse([{ ...marker, modifier: "extraDie" }]).success).toBe(false);
  });

  it("projects the new and historical descriptions only with the selected claws declaration", () =>
  {
    const qualified = (row: Record<string, unknown>) => duelManeuver(readCatalogManeuver(row).definition, true);
    const legacy = qualified(rawClaws);
    const revised = qualified(patch(rawClaws));
    expect(revised.effects).toEqual(legacy.effects);
    const denied = duelManeuver(readCatalogManeuver(patch(rawClaws)).definition);
    expect(denied).toMatchObject({ effects: [], simulatable: false });
    expect(availableProactiveManeuvers(createRuntime(makeSnapshot("A", { maneuvers: [denied] })))).toEqual([]);
    const unrelated = qualified(source("Inny manewr", graspingClawsDescription, { effects: [marker] }));
    expect(unrelated).toMatchObject({ effects: [], simulatable: false });
    expect(qualified({ ...patch(rawClaws), structuredRequirements: [] })).toMatchObject({ effects: [], simulatable: false });
  });

  it("replays both claws projections as a bonus to one blow and ignores a marker embedded in a state", () =>
  {
    const b = makeSnapshot("B", { offense: makeOffense("return", 2, 4), maxHp: 100 });
    const attack = makeOffense("claw-profile", 2, 4);
    const a = {
      ...makeSnapshot("A", { offense: attack, maxHp: 100, initiativeValue: 30 }),
      clawsOffenseId: attack.id,
    };
    const legacy = duelManeuver(readCatalogManeuver(rawClaws).definition, true);
    const current = duelManeuver(readCatalogManeuver(patch(rawClaws)).definition, true);
    const out = (maneuvers: typeof a.maneuvers) => runCombat({ ...a, maneuvers }, b, {
      seed: 33, maxRounds: 1, policyA: attackPolicy, policyB: basicAttackPolicy,
    });
    const currentLog = out([current]);
    expect(currentLog.events).toContainEqual(expect.objectContaining({ kind: "attack", actorId: "A", claws: { own: 2, opponent: 2 } }));
    expect(currentLog.events.some(event => event.kind === "damage")).toBe(false);

    const historical = reproduceFight({
      rulesVersion: "duel-14", a: { ...a, maneuvers: [legacy] }, b, seedStart: 33, count: 1, maxRounds: 1,
      policyA: { name: "scripted", sequence: [legacy.name] }, policyB: { name: "basicAttack" },
    }, 33);
    expect(historical.events).toContainEqual(expect.objectContaining({ kind: "attack", actorId: "A", claws: { own: 2, opponent: 2 } }));

    for (const forged of [
      { ...legacy, name: "Obcy manewr" },
      { ...legacy, description: "Zadaje osobne obrażenie." },
      { ...current, structuredRequirements: [] },
    ])
    {
      for (const rulesVersion of ["duel-6", "duel-14", "duel-15"])
        expect(canReplay({ rulesVersion, a: { ...a, maneuvers: [forged] }, b, seedStart: 33, count: 1 })).toBe(false);
      expect(out([forged]).events.some(event => event.kind === "attack" && event.claws)).toBe(false);
    }

    const authored = { a: { ...a, maneuvers: [current] }, b, seedStart: 33, count: 1 };
    expect(canReplay({ ...authored, rulesVersion: "duel-15" })).toBe(false);
    expect(canReplay({ ...authored, rulesVersion: COMBAT_RULES_VERSION })).toBe(true);
    const state = { name: "Unrelated state", baseGrade: 1, variantsByGrade: { 1: [marker] as Effect[] } };
    expect(canReplay({ ...authored, a: { ...a, maneuvers: [legacy], state }, rulesVersion: "duel-15" })).toBe(false);
    const rejected = runCombat({ ...a, state }, b, { seed: 33, maxRounds: 1, policyA: attackPolicy });
    expect(rejected.events.some(event => event.kind === "attack" && event.claws)).toBe(false);
  });
});
