import { describe, expect, it } from "vitest";
import { findCatalogDescriptionWarnings, hasCatalogDescriptionHeader, hasCatalogMetadataReference } from "../catalogDescriptionMetadata";

const fields = { name: "Próba lodu", grade: 2, castTime: "Natychmiastowa", cooldown: 4, price: 8 } as const;

describe("catalog description metadata", () => {
  it("recognizes a copied header with a rank and flags its stated values independently", () => {
    const description = "PRÓBA LODU II (Nadnatychmiastowa, odnowienie 4, 2 esencji). Działa do końca rundy.";
    expect(findCatalogDescriptionWarnings({ ...fields, description })).toEqual([
      "copied-header", "action-conflict", "cooldown-repeat",
    ]);
  });

  it("distinguishes action metadata from longer timing labels and action references", () => {
    const description = "Akcja: Natychmiastowa. Ten manewr jest akcją ponadnatychmiastową.";
    expect(findCatalogDescriptionWarnings({ ...fields, description })).toEqual(["action-repeat", "action-conflict"]);
  });

  it("detects the reviewed leading trigger and trailing action labels", () => {
    const trigger = "Akcja ponadnatychmiastowa po wygranym teście fechtunku/fortelu o co najmniej 4 oczka.";
    const trailing = "Dodaj 1hp tarczy/3esencji maks. 9. Natychmiastowa.";
    expect(findCatalogDescriptionWarnings({ ...fields, description: trigger })).toEqual(["action-conflict"]);
    expect(findCatalogDescriptionWarnings({ ...fields, description: trailing })).toEqual(["action-repeat"]);
  });

  it("recognizes Całorundowa as the full-round action in standalone prose and a copied header", () => {
    const description = "Akcja Całorundowa. Atak dystansowy +5, w zasięgu 15 kroków.";
    expect(findCatalogDescriptionWarnings({ ...fields, castTime: "Standardowa", description })).toEqual(["action-conflict"]);
    expect(findCatalogDescriptionWarnings({ ...fields, castTime: "Pełnorundowa", description })).toEqual(["action-repeat"]);
    const copied = "Próba lodu II (Całorundowa, odnowienie 3). Działa do końca rundy.";
    expect(hasCatalogDescriptionHeader(copied)).toBe(true);
    expect(hasCatalogMetadataReference(description)).toBe(true);
    expect(findCatalogDescriptionWarnings({ ...fields, castTime: "Pełnorundowa", description: copied })).toEqual([
      "copied-header", "action-repeat", "cooldown-conflict",
    ]);
  });

  it("finds the action stated for this maneuver inside an activation sentence", () => {
    const description = "Gdy używasz tarczy, możesz wykonać ten manewr jako akcję standardową razem ze zwykłym atakiem.";
    expect(findCatalogDescriptionWarnings({ ...fields, castTime: "Standardowa", description })).toEqual(["action-repeat"]);
    expect(findCatalogDescriptionWarnings({ ...fields, description })).toEqual(["action-conflict"]);
    expect(hasCatalogMetadataReference(description)).toBe(true);
  });

  it("recognizes an inline self-reaction limit without confusing it with effect duration", () => {
    const description = "Gdy używasz tarczy, raz na walkę możesz zareagować na atak. Premia trwa do końca rundy.";
    expect(findCatalogDescriptionWarnings({ ...fields, cooldown: 0, description })).toEqual(["cooldown-repeat"]);
  });

  it("compares standalone labels across separate editor lines", () => {
    const description = "Cena: 8\nOdnowienie: 2 rundy\nEfekt trwa 4 rundy.";
    expect(findCatalogDescriptionWarnings({ ...fields, description })).toEqual(["price-repeat", "cooldown-conflict"]);
  });

  it.each([0, null, undefined])("matches once per fight for cooldown %s", cooldown => {
    const description = "Możesz użyć tego manewru raz na całą walkę w odpowiedzi na atak.";
    expect(findCatalogDescriptionWarnings({ ...fields, cooldown, description })).toEqual(["cooldown-repeat"]);
  });

  it("detects an explicit limit that contradicts a positive cooldown", () => {
    expect(findCatalogDescriptionWarnings({ ...fields, description: "Raz na walkę." })).toEqual(["cooldown-conflict"]);
    expect(findCatalogDescriptionWarnings({ ...fields, description: "Cena 6." })).toEqual(["price-conflict"]);
  });

  it.each([
    "Skróć odnowienie Uniku o 4 rundy.",
    "Raz na walkę możesz wykonać Gardę za akcję standardową.",
    "Gdy używasz tarczy, możesz wykonać Próbę lodu III jako akcję standardową.",
    "Możesz wykonać ten manewr w randze III jako akcję standardową.",
    "Po użyciu tego manewru możesz wykonać Gardę II jako akcję całorundową.",
    "Po akcji standardowej przeciwnika zyskaj 2 punkty do końca rundy.",
    "Próba lodu III (Całorundowa, odnowienie 3) pozostaje dostępna.",
    "Wampiryczna bariera (Natychmiastowa) działa do końca rundy.",
    "Cena 4 + połowa Mocy, zaokrąglona w dół.",
    "Cena 6+3*|cecha|.",
    "Cena: 5.5 esencji wydanych na inne zaklęcie.",
    "Fala: stożek o długości 4 metrów.",
    "Akcję i odnowienie nalicz dopiero po wykonaniu przerzutu.",
  ])("preserves authored rules in %s", description => {
    expect(findCatalogDescriptionWarnings({ ...fields, description })).toEqual([]);
  });

  it("does not infer timing fields for non-castable entries", () => {
    expect(findCatalogDescriptionWarnings({ name: "Garda", description: "Standardowa. Raz na walkę." })).toEqual([]);
  });

  it("retains broader indicators for offline review", () => {
    const text = "Aktywuj inną zdolność (Standardowa, odnowienie 3).";
    expect(hasCatalogDescriptionHeader(text)).toBe(true);
    expect(hasCatalogMetadataReference(text)).toBe(true);
    expect(findCatalogDescriptionWarnings({ ...fields, description: text })).toEqual([]);
  });
});
