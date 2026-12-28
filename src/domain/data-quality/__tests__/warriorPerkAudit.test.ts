import { expect, it } from "vitest";
import { auditPerkMechanics } from "../warriorPerkAudit";

it.each([
  ["  WIĘKSZY FECHTUNEK  ", 8, "sheet", "parowania"],
  ["Skupienie na Broni", 2, "profile", "każdą kość broni"],
  ["Riposta", 1, "event", "przegranym teście"],
  ["Nieumarły", 0, "manual", "podatność na nekromancję"],
  ["Skupienie na Broni", 4, "manual", "tej rangi"],
  ["__proto__", 1, "manual", "tej rangi"],
  ["Większa Inicjatywa", 12, "sheet", "kolejności"],
  ["Specjalizacja w Broni", 6, "profile", "osobną kość obrażeń"],
  ["Wyszkolenie w Tarczy", 3, "profile", "z tarczą"],
  ["Zogniskowanie Broni", 5, "profile", "zmiana rangi"],
  ["Przewaga Wysokości", 1, "manual", "(+1 za kość broni) dodaj 1 pkt obrażeń za każdą kość broni i obrażeń"],
  ["Sztuka Wojenna", 2, "profile", "obrażeń na atak"],
  ["Krytyczny Grot", 1, "event", "maksymalnym wyniku"],
  ["Ryzyko", 2, "manual", "krytycznego pudła"],
])("reviews %s rank %i as %s", (name, grade, stage, note) =>
{
  const result = auditPerkMechanics(name, grade);
  expect(result.stage).toBe(stage);
  expect(result.note).toContain(note);
});
