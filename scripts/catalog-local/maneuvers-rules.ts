import type { Effect, StatBuffEffect } from "@/domain/combat-lab/effects/Effect";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { canonicalJson } from "@/domain/data-quality/dataChangeSet";
import { normalizeManeuverDescription } from "./maneuvers-editorial";

type ReviewedChange = { description: string; effects: Effect[] };
type DefenseField = "immunity" | "resistance" | "reductionBonus" | "parry" | "block";
type DefenseDelta = { key: DefenseField; label: string; amount: number };

const roundEnd = { type: "stat", mode: "self", duration: 1, roundEnd: true } as const;

const defenses: Record<string, { key: DefenseField; label: string }> = {
  niewrażliwość: { key: "immunity", label: "Niewrażliwość" },
  odporność: { key: "resistance", label: "Odporność" },
  redukcja: { key: "reductionBonus", label: "Redukcja" },
  parowanie: { key: "parry", label: "Parowanie" },
  blokowanie: { key: "block", label: "Blokowanie" },
};

const defenseInflections: Record<string, keyof typeof defenses> = {
  niewrażliwości: "niewrażliwość", odporności: "odporność", redukcji: "redukcja",
  parowania: "parowanie", blokowania: "blokowanie", bloku: "blokowanie",
};

const defenseWindow = "Od użycia do końca bieżącej rundy obowiązują modyfikatory. ";

function defenseDeltas(description: string): DefenseDelta[] | undefined
{
  const text = description.startsWith(defenseWindow) ? description.slice(defenseWindow.length) : description;
  const clauses = text.replace(/\.$/u, "").split(/[,.;]\s*|\s+(?:i|oraz|ale)\s+|\s+(?=(?:dodaje|odejmuje)\b)/iu);
  const deltas: DefenseDelta[] = [];
  let previousVerb: string | undefined;
  for (const clause of clauses)
  {
    const signed = /^([\p{L}]+) ([+−-])([1-9]\d*)$/iu.exec(clause);
    const verb = /^(?:(Dodaje|Odejmuje) )?\+?([1-9]\d*) (?:do |od )?([\p{L}]+)$/iu.exec(clause);
    const term = signed?.[1]?.toLowerCase() ?? defenseInflections[verb?.[3]?.toLowerCase() ?? ""];
    const stat = term && defenses[term];
    if (!stat || deltas.some(delta => delta.key === stat.key)) return;

    previousVerb = verb?.[1]?.toLowerCase() ?? previousVerb;
    if (!signed && !previousVerb) return;
    const amount = Number(signed?.[3] ?? verb?.[2]) * (signed ? signed[2] === "+" ? 1 : -1 : previousVerb === "odejmuje" ? -1 : 1);
    if (!Number.isSafeInteger(amount)) return;
    deltas.push({ ...stat, amount });
  }
  return deltas.length > 0 ? deltas : undefined;
}

function identicalEffects(actual: Effect[], expected: Effect[]): boolean
{
  return canonicalJson(actual) === canonicalJson(expected);
}

/** Apply the documented start/expiry rule only to a full, unconditional self-defense clause. */
export function constantDefense(maneuver: ManeuverDefinition): ReviewedChange | undefined
{
  if (maneuver.simulatable === false || maneuver.unsupportedReason) return;
  const deltas = defenseDeltas(maneuver.description);
  if (!deltas) return;
  const stats = Object.fromEntries(deltas.map(({ key, amount }) => [key, amount])) as Partial<Record<DefenseField, number>>;
  const effect = { ...roundEnd, ...stats };
  const oldEffect: StatBuffEffect = { type: "stat", mode: "self", duration: 1, ...stats };
  if (maneuver.effects.length && !identicalEffects(maneuver.effects, [effect]) && !identicalEffects(maneuver.effects, [oldEffect]))
    return;
  const description = defenseWindow + deltas.map(({ label, amount }) =>
    label + " " + (amount > 0 ? "+" : "−") + Math.abs(amount) + ".").join(" ");
  return { description, effects: [effect] };
}

export function ethereality(maneuver: ManeuverDefinition): ReviewedChange | undefined
{
  if (maneuver.name !== "Eteryczność" || maneuver.grade < 1 || maneuver.grade > 5 ||
    maneuver.castTime !== "Natychmiastowa" || maneuver.cooldown !== (maneuver.grade === 5 ? 5 : 4) ||
    maneuver.simulatable === false || maneuver.unsupportedReason) return;
  const resistance = Math.min(3, maneuver.grade);
  const duration = Math.max(1, maneuver.grade - 2);
  const original = "Dodaje " + resistance + " odporności" + (duration === 1 ? "" : " na " + duration + " rundy") + ".";
  const description = "Od użycia zwiększ odporność o " + resistance +
    (duration === 1 ? " do końca bieżącej rundy." : " na " + duration + " rundy, licząc bieżącą jako pierwszą.") +
    " Ponowne użycie odświeża efekt bez kumulacji.";
  if (maneuver.description !== original && maneuver.description !== description) return;
  const effects: Effect[] = [{
    type: "stat", mode: "self", resistance, duration, roundsIncludingCurrent: true, refreshGroup: "ethereality",
  }];
  if (!identicalEffects(maneuver.effects, [{ type: "stat", mode: "self", duration: 1, resistance }]) &&
    !identicalEffects(maneuver.effects, effects)) return;
  return { description, effects };
}

export function felineInstinct(maneuver: ManeuverDefinition): ReviewedChange | undefined
{
  if (maneuver.name !== "Koci Instynkt" || maneuver.grade < 1 || maneuver.grade > 3 ||
    maneuver.castTime !== "Natychmiastowa" || maneuver.cooldown !== 0 || maneuver.simulatable === false ||
    maneuver.unsupportedReason) return;
  const resistance = maneuver.grade;
  const original = "Dodaje 1 niewrażliwości " + (resistance === 1 ? "" : "i ") + resistance + " odporności.";
  const description = "Od ataku, na który reagujesz, do końca rundy zwiększ Niewrażliwość o 1 i odporność o " + resistance +
    ". Ponowne użycie odświeża efekt bez kumulacji.";
  if (maneuver.description !== original && maneuver.description !== description) return;
  const effects: Effect[] = [{ ...roundEnd, immunity: 1, resistance, refreshGroup: "koci-instynkt" }];
  if (!identicalEffects(maneuver.effects, [{ type: "stat", mode: "self", duration: 1, immunity: 1 }]) &&
    !identicalEffects(maneuver.effects, effects)) return;
  return { description, effects };
}

export function reviewedDodge(maneuver: ManeuverDefinition): ReviewedChange | undefined
{
  const { name, grade, castTime, cooldown, effects: current, simulatable, unsupportedReason } = maneuver;
  if (grade < 1 || grade > 3 || simulatable === false || unsupportedReason) return;
  let original: string;
  let description: string;
  let effects: Effect[];
  switch (name)
  {
    case "Błyskawiczny":
      if (castTime !== "Natychmiastowa" || cooldown !== 0) return;
      original = "Dodaje +" + grade + " uników.";
      description = "Od użycia do końca bieżącej rundy dodaj " + grade + " do puli uników.";
      effects = [{ ...roundEnd, dodge: grade }];
      if (current.length && !identicalEffects(current, effects)) return;
      break;
    case "Raptowny Uskok":
      if (castTime !== "Standardowa" || cooldown !== 5) return;
      original = "Dodaje " + (grade + 1) + " uników, -2 dmg.";
      description = "Od użycia do końca bieżącej rundy dodaj " + (grade + 1) +
        " do puli uników i odejmij 2 od obrażeń każdego własnego trafionego ataku fizycznego.";
      effects = [{ ...roundEnd, dodge: grade + 1, physicalDamage: -2 }];
      if (!identicalEffects(current, priorStat({ dodge: grade + 1 })) && !identicalEffects(current, effects)) return;
      break;
    case "Wyostrzenie Zmysłów Zwierza":
      if (castTime !== "Standardowa" || cooldown !== 0) return;
      original = "Dodaje " + grade + " uników na 3 rundy.";
      description = "Od użycia dodaj " + grade + " do puli uników na 3 rundy, licząc bieżącą jako pierwszą." +
        " Ponowne użycie odświeża efekt bez kumulacji.";
      effects = [{ type: "stat", mode: "self", dodge: grade, duration: 3, roundsIncludingCurrent: true, refreshGroup: "animal-senses" }];
      if (!identicalEffects(current, priorStat({ dodge: grade })) && !identicalEffects(current, effects)) return;
      break;
    default:
      return;
  }
  if (maneuver.description === original || maneuver.description === description) return { description, effects };
}

export function accumulationDescription(grade: number): string
{
  return `Od następnej rundy wszystkie Twoje aktywne postawy mają rangę wyższą o 1 przez ${grade + 1} rundy.`;
}

export function projectedDescription(maneuver: ManeuverDefinition): string
{
  switch (maneuver.name)
  {
    case "Pełniejsza Zasłona":
      return "Przy deklaracji rzuć 1k2. Dodaj wynik do parowania do końca rundy.";
    case "Instynktowny Unik":
      return "W reakcji rzuć 1k6. Dodaj wynik do uników od bieżącego ataku do końca rundy.";
    case "Lewy Sierpowy":
      return "Od deklaracji do końca rundy odejmij 1 od parowania. Dodaj 1k2 obrażeń do najbliższego ciosu wręcz w tej turze.";
    case "Prawy Sierpowy":
      return "Od deklaracji do końca rundy odejmij 2 od parowania. Dodaj 2 obrażenia do najbliższego ciosu wręcz w tej turze.";
    case "Prawy Prosty":
    case "Dualny Cios":
      return "Dodaj " + (maneuver.name === "Prawy Prosty" ? "1 obrażenie" : "2 obrażenia") +
        " do najbliższego ciosu wręcz w tej turze.";
    case "Akumulacja Postaw":
      return accumulationDescription(maneuver.grade);
    default:
      return normalizeManeuverDescription(maneuver.name, maneuver.grade, maneuver.description);
  }
}

type IncompleteMapping = {
  name: string;
  source: (maneuver: ManeuverDefinition) => boolean;
  effects: (maneuver: ManeuverDefinition) => Effect[];
  reason: string;
};

function priorStat(delta: Partial<StatBuffEffect>): Effect[]
{
  return [{ type: "stat", mode: "self", duration: 1, ...delta }];
}

const incompleteMappings: readonly IncompleteMapping[] = [
  {
    name: "Bariera Wampiryzmu", source: m => m.grade === 1 && m.description === "Dodaje 10 pwT.",
    effects: () => priorStat({ barrier: 10 }),
    reason: "Premia wymaga utworzenia puli bariery w trakcie walki. Zapisany efekt nie zwiększa tej puli.",
  },
  {
    name: "Diabelska Egida", source: m => m.grade === 1 &&
      /^Dodaje 1 niewra[żź]liwości na jeden atak\. 10e\.$/u.test(m.description),
    effects: () => priorStat({ immunity: 1 }),
    reason: "Premia wymaga zapłaty 10 esencji i zużywa się na jednym ataku. Zapisany efekt pomija koszt i zużycie.",
  },
  {
    name: "Mocne Rozpostarcie Skrzydeł", source: m => m.grade === 1 && m.description === "Dodaje 2 odporności ale -1 inicjatywy.",
    effects: () => priorStat({ resistance: 2 }),
    reason: "Zapis pomija karę do inicjatywy. Trzeba ustalić, czy zmienia wynik już ustalony, czy modyfikator testu.",
  },
  {
    name: "Wężowy Ruch", source: m => m.grade === 1 && m.description === "Zwiększa Siłę Krytyka o 1 oraz Szansę Krytyka o 1.",
    effects: () => priorStat({ critPower: 1 }),
    reason: "Zapis dodaje tylko siłę krytyka. Opis obejmuje też szansę krytyka, a zakres objętych kości i ataków wymaga sprawdzenia.",
  },
];

export function incompleteManeuverMapping(maneuver: ManeuverDefinition): string | undefined
{
  return incompleteMappings.find(row => row.name === maneuver.name && row.source(maneuver) &&
    identicalEffects(maneuver.effects, row.effects(maneuver)))?.reason;
}

const unimplementedRules = [
  { pattern: /(?:kończ\p{L}*|zmniejsz\p{L}*|zwiększ\p{L}*|podw\p{L}*|wydłuż\p{L}*|skrac\p{L}*|zeruj\p{L}*)[^.]*czas\p{L}* odnow\p{L}*|odnow\p{L}* (?:dowolnego|kolejnego|innych) manewr\p{L}*/iu,
    reason: "Reguła zmienia odnowienie innego użycia. Pojedynek zachowuje katalogowy czas odnowienia." },
  { pattern: /(?:wszystkim|wszystkich|każdemu|każdej)[^.]* (?:w zasięgu|w okolicy|w odległości|ze stada)|(?:dodatkowego wroga|w dwa cele|(?:do|w) \d+ (?:celi|celów|cele))|sojuszni(?:kom|ka|cy|kiem)|wierzchowc\p{L}+|towarzyszowi/iu,
    reason: "Reguła wymaga wielu uczestników albo osobnego wierzchowca. Pojedynek 1:1 nie rozlicza wskazanych celów." },
  { pattern: /stack\p{L}* choroby|zwiększ\p{L}* (?:rangę kości|skalę trudności) choroby|znam\p{L}* jadu|test\p{L}*[^.]*powtarzan\p{L}* co rundę/iu,
    reason: "Reguła wymaga śledzenia odrębnych poziomów choroby lub jadu i kolejnych testów. Pojedynek nie rozlicza tego przebiegu." },
  { pattern: /(?:\d+\s*esencji|koszt\p{L}*[^.]*esencji)/iu,
    reason: "Reguła wiąże skutek z kosztem albo skalowaniem Esencji. Zapis manewru nie rozlicza wymaganej deklaracji i kosztu." },
  { pattern: /(?<!\p{L})(?:z powietrza|od tyłu|z ukrycia|za plecami|w wodzie|pod sobą)(?!\p{L})|w zasięgu \d+ krok\p{L}*|stoż\p{L}* \(/iu,
    reason: "Reguła zależy od położenia albo obszaru. Pojedynek nie ustala relacji przestrzennych potrzebnych do tego manewru." },
  { pattern: /(?<=\d) H\b|koszt\p{L}*[^.]*harmoni\p{L}*|(?<!\p{L})harmonii[+−]/iu,
    reason: "Reguła wymaga odrębnej puli Harmonii albo jej wartości. Pojedynek nie rozlicza tej puli." },
  { pattern: /wyb\p{L}*[^.]*koś\p{L}*[^.]*zadaje trafienie krytyczne|zadaje obrażenia krytyczne niezależnie od wyniku|krytyczne trafienie zastępuje krytyczne pudło/iu,
    reason: "Reguła wymusza lub zamienia wynik trafienia krytycznego. Brakuje odpowiadającego trybu wyboru kości i rozliczenia wyniku." },
];

export function manualManeuverReason(description: string): string | undefined
{
  return unimplementedRules.find(rule => rule.pattern.test(description))?.reason;
}
