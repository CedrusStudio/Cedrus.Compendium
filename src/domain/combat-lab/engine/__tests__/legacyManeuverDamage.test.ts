import { describe, expect, it } from "vitest";
import type { CastTime } from "@/domain/characters/Castable";
import type { DamageEffect, Effect } from "../../effects/Effect";
import { effectsAuthoringSchema } from "../../effects/effectAuthoringSchema";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import type { ActionPolicy } from "../ai/policy";
import { reviewLegacyDamage } from "../legacyManeuverDamage";
import { runCombat } from "../runCombat";
import { makeOffense, makeSnapshot } from "./engineFixtures";

function damage(amount: number, grade: number, bonus: number): DamageEffect
{
  return { damageType: "zwyczajne", damage: { bonus, grade, amount }, type: "damage" };
}

function maneuver(name: string, effects: Effect[], options: { castTime?: CastTime; cooldown?: number; grade?: number; description?: string } = {})
{
  return toManeuverDefinition({
    id: name, name, effects, simulatable: true, grade: options.grade ?? 1, description: options.description ?? "",
    castTime: options.castTime ?? "Standardowa", cooldown: options.cooldown ?? 0, price: 2, tags: [],
  });
}

const roundEnd = { type: "stat", mode: "self", duration: 1, roundEnd: true };
const w2AndFlatCorrections = [
  ["Pełniejsza Zasłona", "Dodaje 1k2 parowania.", damage(1, 1, 0), "Standardowa", 0,
    [{ ...roundEnd, parryDieGrade: 1 }]],
  ["Instynktowny Unik", "Dodaje 1k6 do uników.", damage(1, 3, 0), "Natychmiastowa", 0,
    [{ ...roundEnd, dodgeDieGrade: 3 }]],
  ["Lewy Sierpowy", "Dodaje 1k2 obrażeń, odejmuje 1 parowania.", damage(1, 1, 0), "Standardowa", 0,
    [{ ...roundEnd, parry: -1 }, { type: "roll", modifier: "meleeDamage", grade: 1 }]],
  ["Prawy Sierpowy", "Dodaje 2 obrażenia, odejmuje 2 parowania.", damage(0, 0, 2), "Standardowa", 0,
    [{ ...roundEnd, parry: -2 }, { type: "roll", modifier: "meleeDamage", bonus: 2 }]],
  ["Prawy Prosty", "Dodaje 1 obrażenie.", damage(0, 0, 1), "Standardowa", 0,
    [{ type: "roll", modifier: "meleeDamage", bonus: 1 }]],
  ["Dualny Cios", "Dodaje 2 dmg.", damage(0, 0, 2), "Standardowa", 6,
    [{ type: "roll", modifier: "meleeDamage", bonus: 2 }]],
] as const;

describe("legacy maneuver damage review", () =>
{
  it.each(w2AndFlatCorrections)("corrects the historical mapping of %s", (name, description, oldEffect, castTime, cooldown, expected) =>
  {
    const source = maneuver(name, [oldEffect], { description, castTime, cooldown });
    const checkedEffects = effectsAuthoringSchema.parse(expected);
    const reviewed = reviewLegacyDamage(source);
    expect(reviewed).toEqual({ ...source, effects: checkedEffects });
    expect(source.effects).toEqual([oldEffect]);
    expect(reviewLegacyDamage(reviewed)).toBe(reviewed);
  });

  it.each([
    maneuver("Predykcja Drapieżnika", [damage(1, 4, 0)], { castTime: "Natychmiastowa" }),
    maneuver("Szpon Cienia", [
      { ...damage(1, 10, 0), damage: { ...damage(1, 10, 0).damage, isPhantom: true } },
    ], { castTime: "Pełnorundowa" }),
    maneuver("Wampirzy Instynkt", [damage(1, 4, 0), { type: "stat", mode: "self", duration: 1, immunity: 1 }],
      { castTime: "Natychmiastowa" }),
    maneuver("Opoka Zimna", [
      { ...damage(0, 0, 2), damageType: "nieuchronne" }, { type: "stat", mode: "self", duration: 1, resistance: 3 },
    ], { grade: 2 }),
    maneuver("Raptowna Napaść", [damage(0, 0, 6)], { grade: 5 }),
  ])("excludes the incomplete projection of $name", source =>
  {
    const original = structuredClone(source);
    expect(reviewLegacyDamage(source)).toMatchObject({
      id: source.id, effects: [], simulatable: false, unsupportedReason: expect.any(String),
      castTime: source.castTime, cooldown: source.cooldown,
    });
    expect(source).toEqual(original);
  });

  it.each([
    maneuver("New combat effect", [damage(1, 4, 0)]),
    maneuver("Chwytne Szpony", [damage(0, 0, 1)]),
    maneuver("Jager", [damage(1, 5, 0)]),
    maneuver("Wezwanie Do Natarcia", [damage(0, 0, 1)]),
    maneuver("Raptowna Napaść", [damage(0, 0, 7)], { grade: 6 }),
    maneuver("Raptowna Napaść", [
      { type: "stat", mode: "self", duration: 1, roundEnd: true, reductionBonus: -2 },
      { type: "roll", modifier: "meleeDamage", bonus: 2 },
    ]),
    maneuver("Szpon Cienia", [
      { type: "save", who: "target", pool: { pool: [] }, st: 7, onFail: [damage(1, 10, 0)] },
    ], { castTime: "Pełnorundowa" }),
    maneuver("Prawy Prosty", [damage(0, 0, 2)], { description: "Dodaje 1 obrażenie." }),
  ])("retains ineligible source $name untouched", source =>
  {
    expect(reviewLegacyDamage(source)).toBe(source);
  });

  it("preserves exclusions and requires the reviewed timing and description for a simple correction", () =>
  {
    const source = maneuver("Prawy Prosty", [damage(0, 0, 1)], { description: "Nowy opis." });
    const excluded = { ...source, simulatable: false, unsupportedReason: "Wykluczenie ręczne." };
    expect(reviewLegacyDamage(excluded)).toBe(excluded);
    expect(reviewLegacyDamage(source)).toMatchObject({ simulatable: false, effects: [] });
    expect(reviewLegacyDamage({ ...source, description: "Dodaje 1 obrażenie.", castTime: "Natychmiastowa" }))
      .toMatchObject({ simulatable: false, effects: [] });
  });

  it("uses a single weapon hit on the reviewed snapshot and keeps the original stored action unchanged", () =>
  {
    const source = maneuver("Prawy Prosty", [damage(0, 0, 1)], { description: "Dodaje 1 obrażenie." });
    const offense = makeOffense("weapon", 0, 0);
    offense.damageBonus.bonus = 10;
    const a = makeSnapshot("A", { initiativeValue: 30, offense, maneuvers: [source] });
    const b = makeSnapshot("B");
    const policyA: ActionPolicy = {
      name: "use offered maneuver",
      chooseAction: (_self, _opponent, options) => options.find(option => option.kind === "maneuver") ?? { kind: "pass" },
    };
    const options = { seed: 7, maxRounds: 1, policyA };
    const legacy = runCombat(a, b, options);
    const revised = runCombat({ ...a, maneuvers: [reviewLegacyDamage(source)] }, b, options);

    expect(legacy.events.filter(event => event.kind === "damage")).toMatchObject([{ sourceId: "A", amount: 1 }]);
    expect(revised.events.filter(event => event.kind === "damage")).toEqual([]);
    expect(revised.events.filter(event => event.kind === "attack" && event.actorId === "A"))
      .toMatchObject([{ raw: 11, defense: { source: 1 } }]);
    expect(runCombat(a, b, options)).toEqual(legacy);
  });
});
