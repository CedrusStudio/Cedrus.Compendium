import { describe, expect, it } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { reproduceFight } from "../../persistence/reproduceFight";
import { COMBAT_RULES_VERSION, DUEL_14_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { basicAttackPolicy, type ActionPolicy } from "../ai/policy";
import { tacticalPolicy } from "../ai/tacticalPolicy";
import type { CombatEvent } from "../CombatLog";
import { toCombatantSnapshot, type SnapshotSpell } from "../CombatantSnapshot";
import { duelManeuver } from "../ruleCoverage";
import { runCombat, type CombatOptions } from "../runCombat";
import { w12WarriorManeuverReviews, warriorManeuverReviews } from "../warriorManeuvers";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function flat(id: string, damage: number)
{
  const offense = makeOffense(id, 0, 0);
  offense.damageBonus.bonus = damage;
  return offense;
}

function reviewed(rule: "cleave" | "guard")
{
  const { name, grade, castTime, cooldown, original, structuredRequirements } =
    [...warriorManeuverReviews, ...w12WarriorManeuverReviews].find(review => review.rule === rule)!;
  return duelManeuver(toManeuverDefinition({
    id: rule, name, grade, castTime, cooldown, description: original,
    structuredRequirements: structuredRequirements && [...structuredRequirements], tags: [], price: 2,
  }));
}

const duel = { seed: 33, maxRounds: 1 };
const hook = duelManeuver(toManeuverDefinition({
  id: "hook", name: "Prawy Sierpowy", price: 2, grade: 1, cooldown: 0,
  description: "Dodaje 2 obrażenia, odejmuje 2 parowania.", castTime: "Standardowa", tags: [],
  effects: [{ type: "damage", damageType: "zwyczajne", damage: { amount: 0, grade: 0, bonus: 2 } }],
}));
const cleave = reviewed("cleave");
const guard = reviewed("guard");
const spell: SnapshotSpell = {
  id: "spell", name: "Spell", offense: flat("magic", 20), costEssence: 0, castTime: "Natychmiastowa",
};
const attacker = makeSnapshot("A", {
  offense: flat("blade", 5), maxHp: 100, initiativeValue: 30, precisionValue: 30,
});
const target = makeSnapshot("B", { offense: flat("return", 0), maxHp: 100 });
const castFirst: ActionPolicy = {
  name: "choose the separate spell before the weapon",
  chooseAction: (_self, _opponent, options) => options.find(option => option.kind === "spell")
    ?? options.find(option => option.kind === "maneuver") ?? options[0]!,
};
const legacyOptions = [{ legacyS1: true }, { legacyW16: true }] satisfies Partial<CombatOptions>[];

describe("S1 declared threat and damage", () =>
{
  it("uses the effective selected Walka Wręcz value for Garda, including active buffs", () =>
  {
    const fists = flat("fists", 5);
    const sheet = CreateEmptyCharacter({ name: "Boxer", shortName: "B", description: "", tags: [] });
    const character = {
      ...sheet, id: "A", offenses: [fists], defaultOffenseId: fists.id,
      attributes: { ...sheet.attributes,
        initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 },
        martialArt: { grade: 1, value: 6, bonus: 1, testBonus: 99 },
      },
    };
    const boxer = toCombatantSnapshot(character, { unarmedOffenseId: fists.id, addMartialDamage: true });
    const buffed = { ...boxer, state: {
      name: "Walka Wręcz bonus", baseGrade: 1,
      variantsByGrade: { 1: [{ type: "stat", mode: "self", martialArt: 3, duration: 0 }] },
    } } satisfies typeof boxer;
    const defender = makeSnapshot("G", {
      maxHp: 10, defense: makeDefense("parry", { parry: 5 }), maneuvers: [guard],
      offense: flat("blade", 0), attributes: { fencing: { grade: 1, value: 5, bonus: 0, testBonus: 0 } },
    });
    const run = (source = buffed, legacy: Partial<CombatOptions> = {}) => runCombat(source, defender, {
      ...duel, policyA: basicAttackPolicy, policyB: tacticalPolicy("balanced"), ...legacy,
    }).events;
    const resolution = (events: ReturnType<typeof run>) => events.filter(event =>
      (event.kind === "attack" && event.actorId === "A") ||
      (event.kind === "decision" && event.actorId === "G" && event.phase === "reaction"));

    expect(guard.warrior).toBe("guard");
    expect(resolution(run())).toMatchObject([
      { kind: "decision", declined: false, threat: { expectedDamage: 15 } },
      { kind: "attack", raw: 15, martialDamage: 10, remainingHp: 5 },
    ]);
    for (const legacy of legacyOptions)
      expect(resolution(run(buffed, legacy))).toMatchObject([
        { kind: "decision", declined: true, threat: { expectedDamage: 5 } },
        { kind: "attack", raw: 15, martialDamage: 10, remainingHp: 0 },
      ]);
    const saved: SavedSimulationConfiguration = {
      a: buffed, b: defender, count: 1, seedStart: duel.seed, maxRounds: duel.maxRounds,
      policyA: { name: "basicAttack" }, policyB: { name: "balanced" },
    };
    const replay = (rulesVersion: string) => reproduceFight({ ...saved, rulesVersion }, saved.seedStart).events;
    expect(replay(DUEL_14_RULES_VERSION)).toEqual(run(buffed, { legacyS1: true }));
    expect(replay("duel-15")).toEqual(run(buffed));
    expect(replay(COMBAT_RULES_VERSION)).toEqual(run());

    for (const source of [
      { ...buffed, addMartialDamage: undefined },
      { ...toCombatantSnapshot(character, { addMartialDamage: true }), state: buffed.state },
    ])
      expect(resolution(run(source))).toMatchObject([
        { kind: "decision", declined: true, threat: { expectedDamage: 5 } },
        { kind: "attack", raw: 5, remainingHp: 10 },
      ]);
  });

  it.each([true, false])("preserves Prawy Sierpowy across a cast (hit %s) and consumes it on the next melee attack", hit =>
  {
    const a = { ...attacker, spells: [spell], precision: { ...attacker.precision, value: hit ? 30 : -30 },
      maneuvers: [hook], state: {
        name: "General roll", baseGrade: 1, variantsByGrade: { 1: [{ type: "roll", modifier: "extraDie", grade: 1 }] },
      } } satisfies typeof attacker;
    const resolve = (spells: SnapshotSpell[], legacy: Partial<CombatOptions> = {}) => runCombat({ ...a, spells }, target,
      { ...duel, policyA: castFirst, ...legacy }).events.filter(
      (event): event is Extract<CombatEvent, { kind: "spellCast" | "attack" }> =>
        (event.kind === "spellCast" || event.kind === "attack") && event.actorId === a.id,
    );

    expect(hook.effects).toContainEqual({ type: "roll", modifier: "meleeDamage", bonus: 2 });
    const current = resolve([spell]);
    expect(current).toMatchObject([
      { kind: "spellCast", hit, raw: hit ? expect.any(Number) : 0, retainedMeleeRolls: 1 },
      { kind: "attack", raw: 7 },
    ]);
    if (hit) expect(current[0]?.raw).toBeGreaterThan(20);
    for (const legacy of legacyOptions)
    {
      const historical = resolve([spell], legacy);
      expect(historical).toMatchObject([{ kind: "spellCast", hit, raw: current[0]?.raw }, { kind: "attack", raw: 5 }]);
      expect(historical[0]).not.toHaveProperty("retainedMeleeRolls");
    }
    expect(resolve([])[0]?.raw).toBeGreaterThan(7);
  });

  it("expires the retained melee modifier at the turn boundary", () =>
  {
    const a = { ...attacker, maneuvers: [hook], spells: [spell] };
    const { events } = runCombat(a, target, { ...duel, policyA: castFirst, maxActionsPerTurn: 1, maxRounds: 2 });
    expect(events.filter(event => (event.kind === "spellCast" || event.kind === "attack") && event.actorId === a.id))
      .toMatchObject([{ kind: "spellCast", retainedMeleeRolls: 1 }, { kind: "attack", raw: 5 }]);
  });

  it("forecasts the melee follow-up from the same retained rolls", () =>
  {
    const a = { ...attacker, maneuvers: [hook], spells: [spell] };
    const b = { ...target, maneuvers: [guard] };
    const run = (legacy: Partial<CombatOptions> = {}) => runCombat(a, b, {
      ...duel, policyA: castFirst, policyB: tacticalPolicy("balanced"), ...legacy,
    }).events.find(event => event.kind === "decision" && event.threat?.source === "spell");
    expect(run()).toMatchObject({ threat: { expectedDamage: 20, possibleFollowUp: 7 } });
    expect(run({ legacyS1: true })).toMatchObject({ threat: { expectedDamage: 20, possibleFollowUp: 5 } });
  });

  it("still cancels the queued maneuver on a melee stagger after the spell", () =>
  {
    const a = { ...attacker, maneuvers: [hook], spells: [spell], state: {
      name: "Independent extra damage", baseGrade: 1,
      variantsByGrade: { 1: [
        { type: "roll", modifier: "extraDie", grade: 1 },
        { type: "roll", modifier: "meleeDamage", bonus: 4 },
      ] },
    } } satisfies typeof attacker;
    const counter = toManeuverDefinition({
      id: "counter", name: "Counter", grade: 1, price: 1, description: "", tags: [], castTime: "Natychmiastowa",
      effects: [{ type: "status", status: "stagger", duration: 1 }],
    });
    const policyB: ActionPolicy = {
      name: "counter after the spell",
      chooseAction: (self, _opponent, options) => self.defenseSpent.sources > 0
        ? options.find(option => option.kind === "maneuver") ?? { kind: "pass" } : { kind: "pass" },
    };
    const { events } = runCombat(a, { ...target, maneuvers: [counter] }, { ...duel, policyA: castFirst, policyB });
    expect(events.filter(event => event.kind === "spellCast" || event.kind === "reaction" ||
      (event.kind === "attack" && event.actorId === a.id))).toMatchObject([
      { kind: "spellCast", retainedMeleeRolls: 2 },
      { kind: "reaction", actorId: target.id, maneuverId: counter.id },
      { kind: "attack", raw: 9, staggered: true },
    ]);
  });

  it("credits Rozpłatanie at the confirming melee attack and stays limited without it", () =>
  {
    const a = { ...attacker, offenses: [flat("blade", 15)], maneuvers: [cleave], spells: [spell] };
    for (const options of [{}, ...legacyOptions])
    {
      const fight = runCombat(a, target, { ...duel, policyA: castFirst, ...options });
      const spellIndex = fight.events.findIndex(event => event.kind === "spellCast");
      const hitIndex = fight.events.findIndex(event => event.kind === "attack" && event.actorId === a.id);
      const row = collectAbilityEvidence(fight, [a, target]).find(item => item.id === cleave.id);

      expect(cleave.warrior).toBe("cleave");
      expect(spellIndex).toBeGreaterThan(0);
      expect(hitIndex).toBeGreaterThan(spellIndex);
      expect(fight.events[hitIndex]).toMatchObject({ cleaveBonus: 1 });
      expect(row?.observations).toMatchObject([
        { kind: "declared" },
        { kind: "effect", detail: "cleave", eventIndex: hitIndex },
      ]);
    }
    const noBlow = runCombat(a, target, { ...duel, policyA: castFirst, maxActionsPerTurn: 1 });
    expect(collectAbilityEvidence(noBlow, [a, target]).find(item => item.id === cleave.id)?.observations)
      .toMatchObject([{ kind: "declared" }, { kind: "limited", detail: "no-resolved-attack" }]);
  });
});
