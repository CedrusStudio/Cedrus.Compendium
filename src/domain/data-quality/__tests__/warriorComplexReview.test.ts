import { expect, it } from "vitest";
import { buildReview } from "../../../../scripts/warrior-review/build";
import type { Entry, Source } from "../../../../scripts/warrior-review/source";
import { reviewComplexRule } from "../../characters/combat/complexRules";
import { inspectComplexRules, inspectIncompleteEffects } from "../warriorComplexReview";

it.each([
  ["Perk", "Po wygranym teście refleksu wymuszonym przez przeciwnika dodaje 6dmg na następną ture przeciw temu przeciwnikowi.", "opponent"],
  ["Stance", "Za wygrany test fechtunku lub fortelu bonus 4 redukcji na następny atak względem przeciwnika który przegrał test.", "opponent"],
  ["Maneuver", "Wybierz kość przeciwnika. Przeciwnik rzuca dwiema takimi kośćmi i wybiera mniejszą z nich.", "variant"],
  ["Perk", "Jesli wyrzucisz co najmniej dwa take same oczka na wybranych dwóch lub trzech nie widomych kościach dodajesz dodatkowo 3 obrażenia.", "doubles"],
  ["Maneuver", "Pozwala strzelać z za zasłony nie tracąc nawet na chwile premii z osłony -5 precyzji.", "cover"],
  ["Stance", "Dodaje 1 woli przeciw testom strachu wszystkim sojusznikom pod dowództwem.", "group"],
  ["Maneuver", "Atakujesz dodatkowego wroga w zasięgu.", "group"],
] as const)("flags evidence in a %s description without assigning support: %s", (kind, description, area) =>
{
  const result = inspectComplexRules(kind, { name: "Próba", grade: 1, description });
  expect(result).toEqual([{ area, status: "candidate", reason: expect.any(String), impact: expect.any(String) }]);
});

it.each([
  { name: "Riposta", description: "Dodaje +1 do uników." },
  { name: "Dublet", description: "Zmniejsza odnowienie manewru „Wyrzuć dublet na kościach broni”." },
  { name: "Potrójny Strzał", description: "Pozwala rzucić trzema kośćmi broni." },
  { name: "Wybór", description: "Dodaje do testów Fechtunku lub Fortelu." },
  { name: "Obrona", description: "Dodaje 1 redukcji walcząc przeciwko przeciwnikowi używającemu walki wręcz." },
  { name: "Stadne Wycie", description: "Umożliwia nadanie sygnału „Stadne Wycie”." },
])("does not use a literal name, an ordinary alternative or one opponent as evidence: $name", rank =>
{
  const kind = rank.name === "Riposta" ? "Maneuver" : "Perk";
  expect(inspectComplexRules(kind, { ...rank, grade: 1 })).toEqual([]);
});

it("retains the reviewed status for each original Riposta rank", () =>
{
  for (const grade of [1, 2, 3])
  {
    const rank = {
      grade,
      name: "Riposta",
      description: "Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje " + grade +
        "dmg na następną turę przeciw temu przeciwnikowi.",
    };
    const known = reviewComplexRule("Perk", rank)!;
    expect(inspectComplexRules("Perk", rank)).toEqual([
      { area: "opponent", status: known.support, reason: known.reason, impact: expect.any(String) },
    ]);
  }
});

const groupDescription = "Dodaje 1 odporności i 2 redukcji każdemu ze stada. Tylko jedno na rundę.";
const groupEffects = [{ type: "stat", mode: "self", duration: 1, resistance: 1 }] as const;

it("leaves a wrapped mapping for contextual review", () =>
{
  expect(inspectIncompleteEffects(groupDescription, [
    { type: "chance", chance: 100, then: [...groupEffects] },
  ])).toEqual([]);
});

function entry(rank: Partial<Entry> & Pick<Entry, "id" | "description">): Entry
{
  return {
    kind: "Maneuver", grade: 1, name: "Stadne Wycie", tags: [], price: 1, replaces: [],
    structuredRequirements: [], invalidRequirements: false, characterIds: [], effects: null, ...rank,
  };
}

it("exports catalog support separately from missing, invalid and incomplete stored effects", () =>
{
  const source: Source = {
    createdAt: "2026-12-21T08:14:58.467Z", manifestSha256: "manifest", hashes: { Maneuver: "maneuvers" },
    characters: [],
    entries: [
      entry({ id: "incomplete", grade: 1, description: groupDescription, effects: groupEffects }),
      entry({ id: "invalid", grade: 2, description: groupDescription, effects: [{ type: "unknown" }] }),
      entry({ id: "missing", grade: 3, description: groupDescription }),
      entry({
        id: "jager", name: "Jager", description: "Pozwala dodać wybraną kość obrażeń ale odejmuje połowę wartości kości od precyzji.",
        effects: [{ type: "damage", damage: { amount: 1, grade: 5, bonus: 0 }, damageType: "zwyczajne" }],
      }),
    ],
  };

  const report = buildReview(source, "b".repeat(40));
  const rows = new Map(report.rows.map(row => [row.id, row]));
  expect(rows.get("incomplete")).toMatchObject({
    mapping: "incomplete",
    complexRules: [{ area: "group", status: "manual", impact: expect.stringContaining("Pojedynek") }],
    effectNotes: expect.arrayContaining([
      expect.stringContaining("dotyczą użytkownika"), expect.stringContaining("premia do redukcji"),
      expect.stringContaining("limitu użycia"),
    ]),
  });
  expect(rows.get("invalid")).toMatchObject({
    mapping: "invalid", complexRules: [{ area: "group", status: "manual" }],
  });
  expect(rows.get("missing")).toMatchObject({
    mapping: "missing", complexRules: [{ area: "group", status: "manual" }],
  });
  expect(rows.get("jager")).toMatchObject({
    mapping: "incomplete",
    effectNotes: expect.arrayContaining([expect.stringContaining("kary do Precyzji")]),
    complexRules: [{ area: "variant", status: "manual" }],
  });
});
