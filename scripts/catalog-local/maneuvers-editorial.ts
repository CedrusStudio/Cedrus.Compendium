import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import { reviewDescription } from "@/domain/data-quality/warriorDescriptions";
import { withDamageUnits } from "./damageUnits";

const typographicalCorrections = [
  [/(?<!\p{L})vs\.?(?!\p{L})/giu, "kontra"],
  [/(?<!\p{L})max\.?(?!\p{L})/giu, "maks."],
  [/(?<=\d)\s*e\b/gi, " esencji"],
  [/(?<=\d)\s*H\b/g, " H"],
  [/\bST\s*=\s*/gi, "ST = "],
  [/\bSt(?=\s+\d)/g, "ST"],
  [/(?<![\p{L}\d])(\d*)\s*k\s*(\d+)(w)?(?![\p{L}\d])/giu, "$1k$2$3"],
  [/(?<![\p{L}\d])k(?=\d)/gu, "1k"],
  [/(?<!\p{L})wykonjesz(?!\p{L})/giu, "wykonujesz"],
  [/(?<!\p{L})pernamentn(ych|e)(?!\p{L})/giu, "permanentn$1"],
  [/(?<!\p{L})maxymaln([aeyą])(?!\p{L})/giu, "maksymaln$1"],
  [/(?<!\p{L})maxymalizuje(?!\p{L})/giu, "maksymalizuje"],
  [/(?<!\p{L})rozporszenie(?!\p{L})/giu, "rozproszenie"],
  [/(?<!\p{L})haromię(?!\p{L})/giu, "Harmonię"],
  [/(?<!\p{L})krytka(?!\p{L})/giu, "krytyka"],
  [/(?<!\p{L})ragnę(?!\p{L})/giu, "rangę"],
  [/(?<!\p{L})radze(?!\p{L})/giu, "randze"],
  [/(?<!\p{L})reflkes(?!\p{L})/giu, "Refleks"],
  [/(?<!\p{L})niewraźliwości(?!\p{L})/giu, "niewrażliwości"],
  [/(?<!\p{L})odpornoąci(?!\p{L})/giu, "odporności"],
  [/(?<!\p{L})wytrwałościo(?!\p{L})/giu, "wytrwałości"],
  [/(?<!\p{L})prezzezewagi(?!\p{L})/giu, "przewagi"],
  [/(?<!\p{L})przezewagi(?!\p{L})/giu, "przewagi"],
  [/(?<!\p{L})skale trudności(?!\p{L})/giu, "skalę trudności"],
  [/(?<!\p{L})fechtunekiem(?!\p{L})/giu, "Fechtunkiem"],
  [/(?<!\p{L})(?:odłuca|odżuca)(?!\p{L})/giu, "odrzuca"],
  [/(?<!\p{L})zadajeje(?!\p{L})/giu, "zadaje"],
  [/(?<!\p{L})przrzut(?!\p{L})/giu, "przerzut"],
  [/(?<!\p{L})czestotliwości(?!\p{L})/giu, "częstotliwości"],
  [/(?<!\p{L})ture(?!\p{L})/giu, "turę"],
  [/(?<!\p{L})runde(?!\p{L})/giu, "rundę"],
  [/(?<!\p{L})chwile(?!\p{L})/giu, "chwilę"],
  [/(?<!\p{L})inicjatywe(?!\p{L})/giu, "inicjatywę"],
  [/(?<!\p{L})range(?!\p{L})/giu, "rangę"],
  [/(?<!\p{L})staki(?!\p{L})/giu, "stacki"],
  [/(?<=\d) celi(?!\p{L})/giu, " celów"],
  [/(?<!\p{L})walke wręcz(?!\p{L})/giu, "Walkę Wręcz"],
  [/(?<!\p{L})wykonywują(?!\p{L})/giu, "wykonują"],
  [/(?<!\p{L})zr[eę]czno[śs][cć](?!\p{L})/giu, "Zręczność"],
  [/(?<!\p{L})bezposredni(ch|e)(?!\p{L})/giu, "bezpośredni$1"],
  [/(?<!\p{L})przegrannym(?!\p{L})/giu, "przegranym"],
  [/(?<!\p{L})powoduje dodaje(?!\p{L})/giu, "powoduje dodanie"],
  [/(?<!\p{L})obronych(?!\p{L})/giu, "obronnych"],
  [/(?<!\p{L})doodanie(?!\p{L})/giu, "dodanie"],
  [/(?<!\p{L})wytrawałości(?!\p{L})/giu, "wytrwałości"],
] as const;

const flatDefenses = new Map([
  ["niewrażliwości", "Niewrażliwość"], ["odporności", "Odporność"],
  ["redukcji", "Redukcja"], ["parowania", "Parowanie"],
  ["blokowania", "Blokowanie"], ["bloku", "Blokowanie"], ["uników", "Uniki"],
]);

function damageNoun(value: string)
{
  const amount = Number(value);
  if (amount === 1) return "obrażenie";
  return amount % 10 >= 2 && amount % 10 <= 4 && (amount % 100 < 12 || amount % 100 > 14)
    ? "obrażenia" : "obrażeń";
}

function normalizeNotation(source: string): string
{
  let text = source.normalize("NFC").trim().replace(/\s+/gu, " ");
  for (const [pattern, replacement] of typographicalCorrections) text = text.replace(pattern, replacement);
  return text.replace(/(?<!\p{L})(\d+)\s*dmg(?!\p{L})/giu, (_, amount: string) => amount + " " + damageNoun(amount))
    .replace(/(?<=\b(?:do|od)) dmg(?!\p{L})/giu, " obrażeń")
    .replace(/(?<!\p{L})dmg(?!\p{L})/giu, "obrażenia")
    .replace(/(?<!\p{L})obrażenia równy(?!\p{L})/giu, "obrażenia równe")
    .replace(/(^|[\s(,=])-\s*(?=\d)/gu, "$1−")
    .replace(/\s+([,.;!?])/gu, "$1")
    .replace(/,(?=\p{L})/gu, ", ")
    .replace(/[ ]{2,}/g, " ");
}

function simpleSentence(text: string): string
{
  const defense = /^(Dodaje|Odejmuje) \+?(\d+) (?:do |od )?(niewrażliwości|odporności|redukcji|parowania|blokowania|bloku|uników)( na \d+ (?:turę|tury|tur|rundę|rundy|rund))?\.?$/iu.exec(text);
  if (defense)
  {
    const [, verb, amount, stat, duration = ""] = defense;
    const sign = verb!.toLowerCase() === "dodaje" ? "+" : "−";
    return flatDefenses.get(stat!.toLowerCase()) + " " + sign + amount + duration + ".";
  }
  const split = /^Dodaje \+?(\d+) (?:dodatkowe? )?obraże(?:nie|nia|ń)[,.]?\s+(?:i |ale )?(?:odejmuje (?:od )?|−)(\d+) (redukcji|parowania|uników|odporności)\.?$/iu.exec(text);
  if (split) return "Obrażenia +" + split[1] + ". " + flatDefenses.get(split[3]!.toLowerCase()) + " −" + split[2] + ".";
  const dice = /^Dodaje (?:(widmową) )?kość obrażeń 1k(\d+)(w)?\.?$/iu.exec(text);
  if (dice) return "Dodaj " + (dice[1] || dice[3] ? "widmową " : "") + "kość obrażeń 1k" + dice[2] + ".";
  const flat = /^Dodaje \+?(\d+) (?:dodatkowe? )?obraże(?:nie|nia|ń)\.?$/iu.exec(text);
  if (flat) return "Obrażenia +" + flat[1] + ".";
  const critical = /^Dodaje \+?(\d+) (?:do )?siły krytyka (?:i|oraz) \+?(\d+) (?:do )?szansy krytyka\.?$/iu.exec(text);
  if (critical) return "Siła krytyka +" + critical[1] + ". Szansa krytyka +" + critical[2] + ".";
  const rank = /^Zwiększa rangę (kości (?:broni|obrażeń)) o (\d+)\.?$/iu.exec(text);
  if (rank) return "Ranga " + rank[1] + " +" + rank[2] + ".";
  const initiative = /^Można dodać \+x do obrażeń za [-−]x od ustalonej inicjatywy \(maks\. \+(\d+)\)\.?$/iu.exec(text);
  if (initiative)
    return "Możesz obniżyć ustaloną inicjatywę o X, aby zwiększyć obrażenia o X. Maksymalna premia do obrażeń wynosi +" +
      initiative[1] + ".";
  return text;
}

// An initial implicit action is addressed to the player. Preserve the subject of later clauses.
const initialActions = [
  [/^Dodaj(?:e|esz) /iu, "Dodaj "],
  [/^Odejmuje /iu, "Odejmij "],
  [/^Zwiększa(?:sz)? /iu, "Zwiększ "],
  [/^Zmniejsza(?:sz)? /iu, "Zmniejsz "],
  [/^Pozwala (wykonać|dodać|rzucić|ponowić|przerzucić|zaatakować|użyć|atakować|strzelać)\b/iu, "Możesz $1"],
  [/^Atakuje(?:sz)? /iu, "Zaatakuj "],
  [/^Rzucasz /iu, "Rzuć "],
  [/^Jeżeli /iu, "Jeśli "],
] as const;

/** Rewrite the wording without deciding scope, targets or duration from prose fragments. */
export function normalizeManeuverDescription(name: string, grade: number, description: string): string
{
  const wording = m6EditorialWording("Maneuver", name, grade);
  if (wording && (description === wording.original || description === wording.m5))
    return wording.revised;
  const text = simpleSentence(normalizeNotation(description));
  if (!text) return description;
  const { proposal } = reviewDescription({ kind: "Maneuver", name, grade, description: text });
  let result = proposal[0]!.toLocaleUpperCase("pl") + proposal.slice(1);
  for (const [pattern, replacement] of initialActions) result = result.replace(pattern, replacement);
  return withDamageUnits(/[.?!…]$/u.test(result) ? result : result + ".");
}
