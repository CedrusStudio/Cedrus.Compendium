import { revisedWarlordDescription } from "@/domain/characters/combat/warlord";
import type { DataChangeRow } from "@/domain/data-quality/dataChangeSet";
import { withDamageUnits } from "../catalog-local/damageUnits";
import { accumulationDescription } from "../catalog-local/maneuvers-rules";

const wounds = new Map([
  [0, { die: 4, markers: "1 znacznik", threshold: 6 }],
  [2, { die: 6, markers: "2 znaczniki", threshold: 7 }],
  [3, { die: 8, markers: "3 znaczniki", threshold: 8 }],
]);

/** The pinned export uses grade 0 for the k4 entry. Keep that identity intact. */
function disease(grade: number)
{
  const wound = wounds.get(grade);
  if (!wound) throw new Error("Unreviewed disease grade.");
  return "Jeśli cel stracił PŻ w wyniku ataku, wykonuje test Wytrwałości. ST wynosi dwukrotność liczby PŻ utraconych w tym ataku. " +
    `Porażka powoduje chorobotwórczą ranę. Rana zadaje 1 pkt obrażeń śmiertelnych przez 1k${wound.die} rund i dodaje ${wound.markers} choroby. ` +
    "Mistrz gry może dodać kolejne znaczniki. Po walce na podstawie ich liczby ustala ST testu Wytrwałości " +
    `z premią równą poziomowi leczenia (ST od ${wound.threshold}). Test określa ryzyko zakażenia.`;
}

/** Apply only within scopeCandidate. Its content pin covers every original hash, ID and resulting patch. */
export function m7Description(row: Pick<DataChangeRow, "collection" | "identityAssertions" | "proposed">)
{
  const { name, grade } = row.identityAssertions;
  const { description } = row.proposed;
  if (!description) return;
  if (row.collection === "Perk")
  {
    if (name === "Specjalizacja Użytkowa" && grade === 1)
      return "Obniż o B koszt użytkowych atutów i zaklęć opiekuna (minimum B). Zwiększ o B koszt ofensywnych i defensywnych manewrów oraz zaklęć.";
    if (name === "Choroba") return disease(grade);
    return withDamageUnits(description);
  }
  if (row.collection === "Stance" && name === "Postawa Wojmistrza")
    return revisedWarlordDescription(grade);
  if (row.collection !== "Maneuver") return description;
  if (name === "Akumulacja Postaw") return accumulationDescription(grade);
  if (name === "Jager" && (grade === 2 || grade === 3))
    return `Dodaj do strzału wybraną kość obrażeń, maksymalnie k${grade === 2 ? 20 : 30}. ` +
      "Od wyniku testu trafienia odejmij połowę maksymalnej wartości tej kości. Dla k10 kara wynosi 5.";
  if (name === "Esencja Wampiryzmu" && grade === 1) return "Dodaj 3k6 obrażeń z kości widmowych.";
  if (name === "Wachlarz Ostrzy" && (grade === 2 || grade === 3)) return `Dodaj ${grade}k4 obrażeń z kości widmowych.`;
  return withDamageUnits(description);
}
