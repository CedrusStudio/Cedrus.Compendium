import { expect, it } from "vitest";
import { reviewedWarlord } from "@/domain/characters/combat/warlord";
import type { ContentCollection } from "@/domain/data-quality/dataChangeSet";
import { withDamageUnits } from "../../../scripts/catalog-local/damageUnits";
import { m7Description } from "../../../scripts/catalog-review/m7Wording";

function description(collection: ContentCollection, name: string, grade: number, text = "Previous")
{
  return m7Description({ collection, identityAssertions: { name, grade }, proposed: { description: text } });
}

it("corrects the utility discount without touching the higher rank or defensive specialization", () => {
  const text = description("Perk", "Specjalizacja Użytkowa", 1);
  expect(text).toContain("o B koszt użytkowych atutów i zaklęć opiekuna (minimum B)");
  expect(text).toContain("o B koszt ofensywnych i defensywnych manewrów oraz zaklęć");
  expect(description("Perk", "Specjalizacja Użytkowa", 2)).toBe("Previous");
  expect(description("Perk", "Specjalizacja Defensywna", 1)).toBe("Previous");
});

it.each([[0, 4, 1, 6], [2, 6, 2, 7], [3, 8, 3, 8]])("keeps the original wound for disease grade %i", (grade, die, markers, st) => {
  const text = description("Perk", "Choroba", grade);
  expect(text).toContain("dwukrotność liczby PŻ utraconych w tym ataku");
  expect(text).toContain(`1k${die} rund i dodaje ${markers} znacznik`);
  expect(text).toContain(`ST od ${st}`);
});

it("leaves unreviewed and absent descriptions alone", () => {
  expect(() => description("Perk", "Choroba", 1)).toThrow(/grade/);
  expect(m7Description({ collection: "Perk", identityAssertions: { name: "Choroba", grade: 0 }, proposed: {} })).toBeUndefined();
  expect(description("Maneuver", "Choroba", 0)).toBe("Previous");
});

it.each([2, 3, 4, 5])("preserves both accepted and current warlord descriptions for grade %i", grade => {
  const name = "Postawa Wojmistrza";
  const text = description("Stance", name, grade)!;
  expect(text).toContain("zachowaj wybór");
  expect(text.includes("z I na II")).toBe(grade === 2);
  const old = "Przed wejściem w postawę wybierz jeden wariant." + text.slice(text.indexOf(" Wariant obrażeń"));
  for (const candidate of [text, old])
    expect(reviewedWarlord({ name, grade, description: candidate })).toBe(true);
  expect(reviewedWarlord({ name, grade, description: text + " Extra." })).toBe(false);
});

it.each([[2, 20], [3, 30]])("specifies the shot test and die cap for Jager %i", (grade, sides) => {
  const text = description("Maneuver", "Jager", grade);
  expect(text).toContain(`maksymalnie k${sides}`);
  expect(text).toContain("Od wyniku testu trafienia");
  expect(text).toContain("Dla k10 kara wynosi 5.");
});

it.each([["Wachlarz Ostrzy", 2, "2k4"], ["Wachlarz Ostrzy", 3, "3k4"], ["Esencja Wampiryzmu", 1, "3k6"]] as const)(
  "preserves the phantom pool of %s %i", (name, grade, dice) => {
    expect(description("Maneuver", name, grade)).toBe(`Dodaj ${dice} obrażeń z kości widmowych.`);
  });

it("handles Polish word boundaries and preserves multi-digit values and die expressions", () => {
  const text = "Dodaj 1 obrażeń, +4 obrażeń. 11 obrażeń, 1k4+1 obrażeń, 1k4-2 obrażeń.";
  const result = "Dodaj 1 pkt obrażeń, +4 pkt obrażeń. 11 obrażeń, 1k4+1 obrażeń, 1k4-2 obrażeń.";
  expect(withDamageUnits(text)).toBe(result);
  expect(withDamageUnits(result)).toBe(result);
});
