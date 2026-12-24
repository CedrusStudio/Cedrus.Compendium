import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import { perkWording } from "@/domain/characters/combat/perkWording";

export const legacyCzyrakownikDescription = "Za każde 5 PŻ straty Czyrakownik zyskuje dodatkowo bonus 2 obrażeń do ataku.";

const tests = new Map([
  ["fortelu", "Fortelu"], ["fechtunku", "Fechtunku"], ["refleksu", "Refleksu"], ["precyzji", "Precyzji"],
  ["woli", "Woli"], ["wytrwałości", "Wytrwałości"], ["walki wręcz", "Walki Wręcz"],
  ["przeciwko magii", "przeciw magii"], ["spornych przeciwko fortelowi", "sporne przeciw Fortelowi"],
]);
const bonuses = new Map([
  ["parowania", "Parowanie"], ["blokowania", "Blokowanie"], ["blokowania tarczą", "Blokowanie tarczą"],
  ["unikania", "Uniki"], ["esencji", "Esencja"], ["punktów harmonii", "Punkty Harmonii"],
  ["poziomu leczenia", "Poziom leczenia"], ["poziomów leczenia", "Poziom leczenia"],
]);

function simpleBonus(text: string): string | undefined
{
  const bonus = /^Dodaje \+?(\d+) (.+?)\.?$/iu.exec(text);
  if (bonus)
  {
    const stat = bonuses.get(bonus[2].toLowerCase());
    if (stat) return `${stat} +${bonus[1]}.`;
  }
  const test = /^Dodaje \+?(\d+) do testów (.+?)\.?$/iu.exec(text);
  if (test)
  {
    const target = tests.get(test[2].toLowerCase());
    if (target) return `Testy ${target} +${test[1]}.`;
  }
  const pool = /^Dodaje (\d+)hp i (\d+) poziomu leczenia\.$/iu.exec(text);
  if (pool) return `Zdrowie +${pool[1]}. Poziom leczenia +${pool[2]}.`;
  const base = /^Bazow[ay] (.+?)\s*\+(\d+)(?:\. (.*))?\.?$/u.exec(text);
  if (base) return `${base[1]} (wartość bazowa) +${base[2]}.` + (base[3] ? " " + base[3] : "");
  const creature = /^Esencja\s*:?\s*(\d+),\s*Siła zaklęcia (\d+),\s*\+(\d+)\s*vs rozproszenia\.?$/iu.exec(text);
  if (creature) return `Esencja ${creature[1]}. Siła zaklęcia ${creature[2]}. Przeciw rozproszeniom +${creature[3]}.`;
}

function phrase(text: string): string
{
  return text
    .replace(/^\+(\d+)\s*dmg do walki wręcz\.?$/iu, "Obrażenia w walce wręcz +$1.")
    .replace(/^Dodaje (\d+)\s*dmg do ataków strzeleckich\.?$/iu, "Obrażenia ataków strzeleckich +$1.")
    .replace(/^Dodaje (\d+)\s*dmg do ataków przeciw flankowanym wrogom\.?$/iu, "Obrażenia ataków przeciw flankowanym wrogom +$1.")
    .replace(/^Dodaje (\d+) do testów precyzji w testach trafienia zaklęciem\.?$/iu, "Testy Precyzji na trafienie zaklęciem +$1.")
    .replace(/^Dodaje (\d+) do testów fortelu walcząc wręcz\.?$/iu, "Testy Fortelu w walce wręcz +$1.")
    .replace(/^Zwiększa inicjatyw[eę] o (\d+)\.?$/iu, "Inicjatywa +$1.")
    .replace(/^Zwiększa rangę testów inicjatywy o (\d+)\.?$/iu, "Ranga kości testów Inicjatywy +$1.")
    .replace(/^\+(\d+) ranga kości broni\.?$/iu, "Ranga kości broni +$1.")
    .replace(/^\+(\d+) ranga (widmowej )?kości obrażeń\.?$/iu, "Ranga $2kości obrażeń +$1.")
    .replace(/^Siły Zaklęcia \+(\d+)\.?$/iu, "Siła zaklęcia +$1.")
    .replace(/(\d+)\s*hp\b/giu, "$1 PŻ")
    .replace(/\bhp\b/giu, "PŻ")
    .replace(/(\d+)\s*dmg\b/giu, "$1 obrażeń")
    .replace(/\bdmg\b/giu, "obrażenia")
    .replace(/(\d+)esencji\b/giu, "$1 esencji")
    .replace(/(\d+)pwT\b/gu, "$1 pwT")
    .replace(/\bpołowe\b/gu, "połowę")
    .replace(/\brange kości/gu, "rangę kości")
    .replace(/\btesty fechtunki i fortelu/gu, "testy Fechtunku i Fortelu")
    .replace(/^(?:Dodaje |\+)(\d+) obrażeń\.?$/u, "Obrażenia +$1.")
    .replace(/^Dodaje (\d+) obrażeń do ataku, odejmuje (\d+) redukcji\.?$/u,
      "Obrażenia ataku +$1. Redukcja −$2.")
    .replace(/(\d+)pw\b/gu, "$1 pw")
    .replace(/(?<![\d\p{L}])([1-4]) obrażeń\b/gu, "$1 pkt obrażeń")
    .replace(/\bKażede\b/gu, "Każde")
    .replace(/maxymalnej/gu, "maksymalnej")
    .replace(/\bna tą osobę/gu, "na tę osobę")
    .replace(/^\+1 kość broni, \+ kość obrażeń (1k\d+)\.?$/u,
      "Dodaj jedną kość broni i jedną kość obrażeń $1.")
    .replace(/^Dodaje \+(\d+) do rzutów spornych okrzyków\.?$/u, "Rzuty sporne okrzyków +$1.")
    .replace(/^(\p{Ll})/u, letter => letter.toLocaleUpperCase("pl"));
}

export function perkPatch(row: Record<string, unknown>): Record<string, unknown>
{
  const { name, grade, description } = row;
  if (typeof name !== "string" || typeof grade !== "number" || !Number.isInteger(grade) || typeof description !== "string" || !description.trim())
    throw new Error("Missing perk identity or description.");
  const text = description.normalize("NFC").trim().replace(/\s+/gu, " ");
  const editorial = m6EditorialWording("Perk", name, grade);
  if (editorial)
  {
    const source = name === "Skupienie na Broni" || name === "Czyrakownik" ? text : description;
    const legacy = name === "Czyrakownik" &&
      source.replace(/\b5\s*hp\b/iu, "5 PŻ").replace(/\.?$/u, ".") === legacyCzyrakownikDescription;
    return source === editorial.original || source === editorial.m5 || legacy ? { description: editorial.revised } : {};
  }
  const known = perkWording(name, grade);
  // A changed description in a text-sensitive family must not silently unlock a bonus.
  if (known)
    return description === known.original ? { description: known.revised } : {};
  if (name === "Wyszkolenie w unikaniu" && grade >= 1 && grade <= 3 && text === `Dodaje ${Math.min(grade, 2)} unikania`)
    return { description: `Uniki +${grade}.` };
  if (name === "Trwałość Więzi" && grade >= 1 && grade <= 10 && text === `Dodaje ${55 - 5 * grade} esencji`)
  {
    const increment = 55 - 5 * grade;
    const total = grade * (50 + increment) / 2;
    return { description: `Esencja +${increment}. Premie z kolejnych rang sumują się. Łączna premia na tej randze wynosi +${total}.` };
  }
  if (name === "Specjalizacja w Manewrach" && (grade === 1 || grade === 2) &&
    text === `Zmniejsza czas odnowienia konkretnego manewru o 1 (minimum 1//${5 - grade}).`)
    return { description: `Skróć czas odnowienia wybranego manewru o 1 rundę. Po tej zmianie możesz go użyć najwyżej raz na ${5 - grade} rundy.` };
  const proposal = (simpleBonus(text) ?? phrase(text)).replace(/\s+([,.])/gu, "$1").replace(/([^\d])\s*,(?=\p{L})/gu, "$1, ");
  const revised = /[.?!…]$/u.test(proposal) ? proposal : proposal + ".";
  return description === revised ? {} : { description: revised };
}
