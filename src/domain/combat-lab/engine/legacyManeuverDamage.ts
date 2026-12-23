import type { CastTime } from "@/domain/characters/Castable";
import type { DamageEffect, DamageType, Effect, RollModifierEffect, StatBuffEffect } from "../effects/Effect";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";

function flat(bonus: number, damageType: DamageType = "zwyczajne"): DamageEffect
{
  return { type: "damage", damage: { amount: 0, grade: 0, bonus }, damageType };
}

function dice(amount: number, grade: number, bonus = 0, isPhantom = false, damageType: DamageType = "zwyczajne"): DamageEffect
{
  return { type: "damage", damage: { amount, grade, bonus, ...(isPhantom && { isPhantom }) }, damageType };
}

type SimpleProjection = {
  legacy: DamageEffect;
  description: string;
  castTime: CastTime;
  cooldown: number;
  effects: (StatBuffEffect | RollModifierEffect)[];
};

const roundEnd = { type: "stat", mode: "self", duration: 1, roundEnd: true } as const;

const simple = new Map<string, SimpleProjection>([
  ["Pełniejsza Zasłona", {
    legacy: dice(1, 1), description: "Dodaje 1k2 parowania.", castTime: "Standardowa", cooldown: 0,
    effects: [{ ...roundEnd, parryDieGrade: 1 }],
  }],
  ["Instynktowny Unik", {
    legacy: dice(1, 3), description: "Dodaje 1k6 do uników.", castTime: "Natychmiastowa", cooldown: 0,
    effects: [{ ...roundEnd, dodgeDieGrade: 3 }],
  }],
  ["Lewy Sierpowy", {
    legacy: dice(1, 1), description: "Dodaje 1k2 obrażeń, odejmuje 1 parowania.", castTime: "Standardowa", cooldown: 0,
    effects: [{ ...roundEnd, parry: -1 }, { type: "roll", modifier: "meleeDamage", grade: 1 }],
  }],
  ["Prawy Sierpowy", {
    legacy: flat(2), description: "Dodaje 2 obrażenia, odejmuje 2 parowania.", castTime: "Standardowa", cooldown: 0,
    effects: [{ ...roundEnd, parry: -2 }, { type: "roll", modifier: "meleeDamage", bonus: 2 }],
  }],
  ["Prawy Prosty", {
    legacy: flat(1), description: "Dodaje 1 obrażenie.", castTime: "Standardowa", cooldown: 0,
    effects: [{ type: "roll", modifier: "meleeDamage", bonus: 1 }],
  }],
  ["Dualny Cios", {
    legacy: flat(2), description: "Dodaje 2 dmg.", castTime: "Standardowa", cooldown: 6,
    effects: [{ type: "roll", modifier: "meleeDamage", bonus: 2 }],
  }],
]);

type ManualProjection = {
  reason: string;
  /** Reviewed effects, indexed from rank I. */
  byRank: readonly Effect[][];
};

const previousHit: ManualProjection = {
  reason: "Premia zależy od obrażeń zadanych w zdrowie poprzednim atakiem.",
  byRank: [[flat(1)]],
};
const missingReduction = "Premia należy do ciosu, a zapis pomija karę do redukcji.";
const missingRangedTest = "Brakuje testu ataku dystansowego i obsługi zasięgu.";

const manual = new Map<string, ManualProjection>([
  ["Błyskawiczny Cios Barkiem", {
    reason: "Zapis pomija próg obrażeń w zdrowie i wytrącenie przeciwnika z postawy.",
    byRank: [[flat(1)]],
  }],
  ["Brak Litości", previousHit],
  ["Braklitości", previousHit],
  ["Dzika Furia", { reason: missingReduction, byRank: [2, 3, 4].map(bonus => [flat(bonus)]) }],
  ["Grobowy Dotyk", {
    reason: "Widmowa kość obrażeń jest dodatkiem do ciosu.",
    byRank: [3, 4].map(grade => [dice(1, grade, 0, true)]),
  }],
  ["Manifestacja Hir'er'deno", {
    reason: "Obrażenia zależą od aktywnej aury i położenia wszystkich celów.",
    byRank: [[dice(1, 3, 0, false, "nieuchronne")]],
  }],
  ["Ogon Przyssawek", {
    reason: "Brakuje testu ataku z podaną Precyzją i rozliczenia trwałych obrażeń.",
    byRank: [[dice(1, 2)]],
  }],
  ["Opoka Zimna", {
    reason: "Zapis pomija wyzwolenie odwetu przez atak oraz ograniczenie zasięgu.",
    byRank: [1, 2, 3].map(bonus => [
      flat(bonus, "nieuchronne"), { type: "stat", mode: "self", duration: 1, resistance: bonus + 1 },
    ]),
  }],
  ["Pomniejszy Cienisty Vortex", {
    reason: "Brakuje testu dystansowego, zasięgu i wariantu dwurundowego.",
    byRank: [[dice(6, 3, 18, true)]],
  }],
  ["Posnuwanie", {
    reason: "Rzut dotyczy odporności wykonującego, a zapis odejmuje zdrowie przeciwnika.",
    byRank: [[dice(1, 2)]],
  }],
  ["Potok Cienia", {
    reason: "Brakuje testu ataku dystansowego i wyboru do trzech celów.",
    byRank: [[dice(1, 10, 0, true)]],
  }],
  ["Pozbawienie Magii", {
    reason: "Wynik rzutu określa rozproszenie mocy.",
    byRank: [4, 5].map(bonus => [dice(1, 3, bonus)]),
  }],
  ["Predykcja Drapieżnika", {
    reason: "Rzut zwiększa własną redukcję, a zapis odejmuje zdrowie przeciwnika.",
    byRank: [[dice(1, 4)]],
  }],
  ["Raptowna Napaść", { reason: missingReduction, byRank: [2, 3, 4, 5, 6].map(bonus => [flat(bonus)]) }],
  ["Raptowny Głód", { reason: missingReduction, byRank: [2, 3, 4, 5].map(bonus => [flat(bonus)]) }],
  ["Rozdrapanie", {
    reason: "Premia do ciosu zależy od niewrażliwości przeciwnika.",
    byRank: [[flat(2)]],
  }],
  ["Rozgorzenie", {
    reason: "Premia należy do obrażeń aury ognia.",
    byRank: [0, 1, 2].map(bonus => [dice(1, 2, bonus)]),
  }],
  ["Strzał Hazardzisty", {
    reason: "Premia należy do strzału, a zapis pomija karę do jego testu Precyzji.",
    byRank: [[flat(3)]],
  }],
  ["Szpon Cienia", {
    reason: `${missingRangedTest} Obrażenia są blokowalne, a opis drugiej rangi wymaga akcji całorundowej.`,
    byRank: [1, 2].map(amount => [dice(amount, 10, 0, true)]),
  }],
  ["Wampirzy Instynkt", {
    reason: "Rzut zwiększa własne uniki, a zapis odejmuje zdrowie przeciwnika.",
    byRank: [[dice(1, 4), { type: "stat", mode: "self", duration: 1, immunity: 1 }]],
  }],
  ["Wejrzenie w Duszę", {
    reason: missingRangedTest,
    byRank: [[dice(3, 3, 0, false, "śmiertelne")]],
  }],
  ["Widmo Pożaru", {
    reason: "Aura gaśnie na obecną rundę i zyskuje kość w następnej.",
    byRank: [[dice(1, 4, 0, true)]],
  }],
  ["Wieczny Gniew", {
    reason: "Brakuje powiązania z podmiotem zemsty. Utratę PW ponosi wykonujący.",
    byRank: [3, 4].map(grade => [dice(2, grade, 0, true), dice(1, grade)]),
  }],
  ["Wirujące Cienie", {
    reason: "Rzut dotyczy odporności wykonującego, a zapis odejmuje zdrowie przeciwnika.",
    byRank: [[dice(2, 2)]],
  }],
]);

function sameProjection(actual: unknown, expected: unknown): boolean
{
  if (actual === expected) return true;
  if (typeof actual !== "object" || typeof expected !== "object" || actual === null || expected === null) return false;
  if (Array.isArray(actual) !== Array.isArray(expected)) return false;
  const keys = Object.keys(expected);
  return Object.keys(actual).length === keys.length && keys.every(
    key => Object.hasOwn(actual, key) && sameProjection(Reflect.get(actual, key), Reflect.get(expected, key)),
  );
}

function omit(maneuver: ManeuverDefinition, reason: string): ManeuverDefinition
{
  return { ...maneuver, effects: [], simulatable: false, unsupportedReason: reason };
}

/** Review the known W1 damage projections when building a new duel snapshot. */
export function reviewLegacyDamage(maneuver: ManeuverDefinition): ManeuverDefinition
{
  if (maneuver.simulatable === false) return maneuver;

  const correction = simple.get(maneuver.name);
  if (correction && maneuver.grade === 1 && sameProjection(maneuver.effects, [correction.legacy]))
  {
    if (maneuver.description !== correction.description || maneuver.castTime !== correction.castTime ||
      maneuver.cooldown !== correction.cooldown)
      return omit(maneuver, "Zmieniono opis lub czas użycia, ale pozostał stary efekt obrażeń. Sprawdź mapowanie.");
    return { ...maneuver, effects: correction.effects.map(effect => ({ ...effect })) };
  }

  const assessment = manual.get(maneuver.name);
  if (assessment && sameProjection(maneuver.effects, assessment.byRank[maneuver.grade - 1]))
    return omit(maneuver, assessment.reason);

  return maneuver;
}
