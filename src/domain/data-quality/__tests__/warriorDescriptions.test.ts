import { expect, it } from "vitest";
import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import { reviewDescription } from "../warriorDescriptions";

const review = (description: string, effects?: unknown) =>
  reviewDescription({ kind: "Maneuver", name: "Próba", grade: 17, description, effects });

it.each([
  ["Perk", "Cios za ciosem", 1],
  ["Perk", "Defensywna walka wręcz", 4],
  ["Perk", "Czyrakownik", 1],
  ["Perk", "Skupienie na Broni", 2],
  ["Maneuver", "Błyskawiczny Chwyt Za Nadgarstwek", 1],
  ["Maneuver", "Wyrok Dualisty", 3],
] as const)("uses the exact reviewed wording for %s %s rank %d", (kind, name, grade) =>
{
  const { original, m5, revised } = m6EditorialWording(kind, name, grade)!;
  for (const description of [original, m5])
    expect(reviewDescription({ kind, name, grade, description })).toMatchObject({
      proposal: revised, changes: [expect.any(String)], questions: [],
    });
  expect(reviewDescription({ kind, name, grade, description: revised })).toMatchObject({
    proposal: revised, changes: [],
  });
  expect(reviewDescription({ kind, name, grade, description: original + " Dodatkowy warunek." }).proposal)
    .not.toBe(revised);
});

it.each([
  ["Dodaje +19 uników.", "Uniki +19."],
  ["Dodaje 17 niewrażliwości 42 odporności.", "Niewrażliwość +17. Odporność +42."],
  ["Zwiększa odporność o 23, zmniejsza obrażenia o 19.", "Odporność +23. Obrażenia −19."],
  ["Zmniejsza koszt manewrów Harmonii o 7 (min 2).", "Koszt manewrów Harmonii −7. Minimalny koszt wynosi 2."],
  ["Testy fechtunku -7, parowanie +10", "Testy Fechtunku −7. Parowanie +10."],
  ["+15 dmg/kość broni.", "Obrażenia +15 za każdą kość broni."],
  ["Zmniejsza czas odnowienia konkretnego manewru o 5 (minimum 2//9).", "Czas odnowienia konkretnego manewru −5. Minimum 2//9."],
  ["Nie można atakować, dodaje 8 redukcji i 12 odporności. Nie może być użyta do odpoczynku.", "Redukcja +8. Odporność +12. Nie możesz atakować. Nie możesz używać tej postawy do odpoczynku."],
])("normalizes %s without inferring rank progression", (source, expected) =>
{
  const result = review(source);
  expect(result.proposal).toBe(expected);
  expect(result.changes).toHaveLength(1);
  expect(review(result.proposal)).toEqual({ ...result, changes: [] });
});

it("retains a condition and exception when the wording falls outside a known pattern", () =>
{
  const source = "  Dodaje +19 uników. Tylko przeciwko strzałom, chyba że wynik to k8 albo −1.  ";
  expect(review(source).proposal).toBe(source);
  expect(review(source).changes).toEqual([]);
});

it("retains the timing and alternatives without assigning the choice", () =>
{
  const result = review("Dodaje 23 obrażeń i 17 redukcji lub 18 redukcji i 22 obrażeń. Ustalane przed wejściem w postawę.");
  expect(result.proposal).toBe("Przed wejściem w postawę ustala się jeden z wariantów. Obrażenia +23 i redukcja +17 lub obrażenia +22 i redukcja +18.");
  expect(result.questions).toContain("Kto ustala wariant i kiedy można go zmienić?");
});

it("keeps the opposed test outcome, opponent identity and next-turn ambiguity", () =>
{
  const result = review("Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje 12dmg na następną turę przeciw temu przeciwnikowi.");
  expect(result.proposal).toBe("Gdy przegrasz test Fechtunku wymuszony przez przeciwnika, w następnej turze otrzymujesz +12 do obrażeń przeciwko temu przeciwnikowi.");
  expect(result.questions).toContainEqual(expect.stringContaining("Czyja następna tura"));
});

it("flags a different field and a different value in flat stat effects", () =>
{
  const effects = [{ type: "stat", mode: "self", protection: 23, damage: -17 }];
  const result = review("Zwiększa odporność o 23, zmniejsza obrażenia o 19.", effects);
  expect(result.effectNotes).toEqual([
    expect.stringContaining("nie zawierają pola resistance"),
    expect.stringContaining("wartość -17"),
  ]);
  expect(effects).toEqual([{ type: "stat", mode: "self", protection: 23, damage: -17 }]);
});

it("flags self-only coverage for a group rule and retains its separate round limit", () =>
{
  const result = review("Dodaje 12 odporności i 15 redukcji każdemu ze stada. Tylko jedno na rundę.", [{ type: "stat", mode: "self", resistance: 12 }]);
  expect(result.proposal).toBe("Każdy członek stada otrzymuje +12 do odporności i +15 do redukcji. Limit wynosi jedno użycie na rundę.");
  expect(result.effectNotes[0]).toContain("skierowany na użytkownika");
});

it("does not claim absence of a modifier from wrapped or unknown effect payloads", () =>
{
  expect(review("Dodaje +19 do obrażeń.", [{ type: "when", then: [{ type: "stat", damage: 19 }] }]).effectNotes).toEqual([]);
  expect(review("Dodaje +19 do obrażeń.", [null, { type: "stat" }]).effectNotes).toEqual([]);
});

it("retains the exceptional defense term for cover and asks where the bonus applies", () =>
{
  const result = review("Dodaje +38 redukcji jeśli ma się osłonę z prawej i lewej strony. Dodaje +21 blokowania jeśli ma się osłonę tylko z jednej strony. Unieruchamia. Zeruje refleks przeciwko testom strzeleckim, ale podwaja premię z tarczy przeciwko testom strzeleckim+14 za osłonę z każdej ze stron.");
  expect(result.proposal).toContain("+38 do redukcji");
  expect(result.proposal).toContain("+21 do blokowania");
  expect(result.proposal).toContain("+14 za osłonę z każdej strony");
  expect(result.questions[0]).toContain("podwojeniu");
});

it("retains the critical-power expression and the prohibition on replacing the die", () =>
{
  const result = review("Trafienie krytyczne zamiast siły krytyka zadaje kość obrażeń o randze równej (siła krytyka-13). Ta kość nie może zostać zamieniona w żaden sposób na kość broni.");
  expect(result.proposal).toBe("Przy trafieniu krytycznym zamiast siły krytyka zastosuj kość obrażeń o randze równej sile krytyka - 13. Tej kości nie można w żaden sposób zamienić na kość broni.");
});

it.each([
  ["Dodaje 3k8 parowania.", "kość zmienia obronę"],
  ["Zadaje 6 obrażeń za każdą kość broni celu.", "skalowanie"],
  ["Dodaje 7 dmg za każde 9 obrażeń zadanych w zdrowie w poprzednim ataku.", "skalowanie"],
  ["Zadaje 10 obrażeń i odejmuje 17 parowania.", "karę −17 do parowania"],
  ["Dodaje 33 uników, -13 dmg.", "karę −13 do obrażeń"],
  ["Dodaje 14 odporności ale -5 inicjatywy.", "karę −5 do inicjatywy"],
  ["Dodaje 19 niewrażliwości względem jednego wybranego przeciwnika.", "określonego przeciwnika"],
  ["Zadaje 19 obrażeń wszystkim w okolicy 17 kroków.", "odległość, obszar lub wiele celów"],
  ["Możesz dodać wybraną kość obrażeń.", "wybór lub opcjonalne"],
  ["Zadaje dodatkowo 7k8 obrażeń i traci 3k6 pw.", "koszt, stratę lub karę"],
])("flags review of flat mapping for %s", (source, note) =>
{
  const result = review(source, [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 7 }, damageType: "zwyczajne" }]);
  expect(result.effectNotes).toContainEqual(expect.stringContaining(note));
});

it("does not flag a penalty already present in stat fields", () =>
{
  expect(review("Dodaje 42 odporności ale -17 inicjatywy.", [{ type: "stat", resistance: 42, initiative: -17 }]).effectNotes).toEqual([]);
});

it.each([
  ["Dodaje 17 kości broni.", "Dodatkowe kości broni: 17."],
  ["Dodaje 19 obrażenia.", "Dodatkowe obrażenia: 19."],
  ["Dodaje 3k8 parowania.", "Dodaje 3k8 do parowania."],
  ["Dodaje +16 do obrażeń kości broni i kości obrażeń.", "Obrażenia kości broni i kości obrażeń +16."],
  ["Dodaje 2k8 obrażeń, odejmuje 17 parowania.", "Dodaje 2k8 obrażeń. Odejmuje 17 od parowania."],
  ["Wybierasz kostkę i rzucasz dwiema takimi kostkami; bierzesz lepszy wynik.", "Wybierz kostkę. Rzuć dwiema takimi kostkami i weź lepszy wynik."],
  ["Podwaja premię z parowania do redukcji.", "Podwaja premię z parowania do redukcji."],
  ["Za każdą kość zmienia dmg o −17, chyba że wypadnie 4.", "Za każdą kość zmienia dmg o −17, chyba że wypadnie 4."],
])("reviews a common maneuver without adding rules to %s", (source, expected) =>
{
  const result = review(source);
  expect(result.proposal).toBe(expected);
  expect(result.questions.length).toBeGreaterThan(0);
  expect(review(result.proposal)).toEqual({ ...result, changes: [] });
});
