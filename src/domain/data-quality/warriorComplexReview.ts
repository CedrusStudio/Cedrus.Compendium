import { reviewComplexRule } from "../characters/combat/complexRules";
import type { Effect } from "../combat-lab/effects/Effect";

type ComplexRule = NonNullable<ReturnType<typeof reviewComplexRule>>;
type Area = ComplexRule["area"];
type ReviewStatus = ComplexRule["support"] | "candidate";
type CatalogKind = Parameters<typeof reviewComplexRule>[0];
type CatalogRank = Parameters<typeof reviewComplexRule>[1];

export type ComplexRuleReview = {
  area: Area;
  status: ReviewStatus;
  reason: string;
  impact: string;
};

const areas = {
  opponent: {
    label: "Pamięć przeciwnika",
    impact: "Gdy brakuje pamięci o celu i zdarzeniu, premia może objąć innego przeciwnika albo zadziałać w niewłaściwym momencie.",
  },
  variant: {
    label: "Wybór wariantu",
    impact: "Gdy brakuje wyboru, wynik zależy od przyjętego wariantu. Sprawdź dostępne opcje i moment deklaracji.",
  },
  doubles: {
    label: "Dublety i powtórzone wyniki",
    impact: "Uśrednienie rzutu pomija powtórzenia i może zmienić częstość oraz wartość dodatkowych obrażeń.",
  },
  cover: {
    label: "Geometria osłon",
    impact: "Wynik zależy od położenia osłon i kierunku ataku. Bez tej informacji premia obronna może być naliczana w złej sytuacji.",
  },
  group: {
    label: "Grupy i wiele celów",
    impact: "Pojedynek nie pozwala ocenić siły reguły w grupie. Uwzględnij skład grupy, cele i wspólne limity.",
  },
  critical: {
    label: "Zamiana skutku krytyka",
    impact: "Obrażenia zwykłe i krytyczne mogą mieć różne rozkłady, jeśli model pomija zamianę skutku krytyka.",
  },
  cost: {
    label: "Koszt lub odnowienie",
    impact: "Dostępność akcji może się zmienić, jeśli model pomija koszt, minimum lub czas odnowienia.",
  },
} satisfies Record<Area, { label: string; impact: string }>;

export const complexReviewStatuses = {
  manual: "Ocena ręczna",
  partial: "Obsługa częściowa",
  modeled: "Zamodelowano w silniku",
  candidate: "Kandydat z opisu",
} satisfies Record<ReviewStatus, string>;
export const complexReviewAreas = Object.fromEntries(
  Object.entries(areas).map(([area, detail]) => [area, detail.label])
) as Record<Area, string>;

type CandidatePattern = { area: Area; patterns: RegExp[]; reason: string };

// The patterns flag evidence in descriptions for human review. They are never
// used to assign an effect, infer a scope of use or classify combat support.
const candidates: CandidatePattern[] = [
  {
    area: "opponent",
    patterns: [
      /(?:wymuszon\p{L}* przez przeciwnika|test\p{L}* sporn\p{L}*|po otrzymaniu obrażeń|najbliższy atak)[\s\S]*?(?:przeciw(?:ko)?|względem|atak w) (?:temu przeciwnikowi|tego przeciwnika)/iu,
      /(?:następn\p{L}* atak\p{L}*|za każdy wygrany test)[\s\S]*?względem (?:\d+\s+)?przeciwnika,? któr\p{L}* przegrał test/iu,
    ],
    reason: "Opis wiąże skutek z konkretnym przeciwnikiem i wcześniejszym zdarzeniem. Sprawdź, co trzeba zapamiętać i kiedy skutek wygasa.",
  },
  {
    area: "variant",
    patterns: [
      /(?:wybierz|wybierasz) (?:\p{L}+ ){0,3}(?:kostkę|kość|kości)(?=[\s.,]|$)/iu,
      /(?:i wybierasz|spośród \p{L}+ kości wybierasz) (?:dwa dowolne|największy i najmniejszy) wynik/iu,
      /ustalan\p{L}* przed wejściem w postawę/iu,
    ],
    reason: "Opis zawiera wybór kości, wyniku lub wariantu postawy. Sprawdź opcje i moment wyboru.",
  },
  {
    area: "doubles",
    patterns: [
      /wyrzuc\p{L}* dublet\p{L}* na kościach/iu,
      /wyrzuc\p{L}* (?:co najmniej )?(?:dwa|trzy) ta(?:kie|ke) sam(?:e|o) oczka[^.]*kościach/iu,
    ],
    reason: "Opis warunkuje efekt równymi wynikami kości. Sprawdź używane kości, wymagany układ i liczbę wyzwoleń.",
  },
  {
    area: "cover",
    patterns: [
      /osłon[ęąy] (?:z prawej i lewej|tylko z jednej|z każdej ze) strony/iu,
      /strzelać zza zasłony|strzelać z za zasłony/iu,
    ],
    reason: "Opis wiąże korzyść z położeniem osłony lub strzałem zza zasłony. Sprawdź sposób rozstrzygnięcia położenia i ostrzału.",
  },
  {
    area: "group",
    patterns: [
      /każd(?:emu ze stada|ego członka stada)|każdy członek stada/iu,
      /(?:wszyscy|wszystkim|wszystkich|dodaje) (?:atakującym )?(?:sojusznik\p{L}*|przeciwnik\p{L}*|wrog\p{L}*)/iu,
      /(?:dodaje|zmniejsza|zyskuje|odejmuje)[^.]*?(?:sojusznikom|wybranemu sojusznikowi)|wycofujący się sojusznik/iu,
      /(?:wszystkim w okolicy|na wszystkie cele w zasięgu|atakujesz (?:dodatkowego wroga|\p{L}+ dodatkowych wrogów))/iu,
      /wybierz jednego wroga[^.]*\. pozostali muszą/iu,
    ],
    reason: "Opis obejmuje sojusznika, grupę albo więcej niż jeden cel. Sprawdź dobór beneficjentów, zasięg i limity.",
  },
];

export function inspectComplexRules(kind: CatalogKind, rank: CatalogRank): ComplexRuleReview[]
{
  const known = reviewComplexRule(kind, rank);
  if (known)
    return [{ area: known.area, status: known.support, reason: known.reason, impact: areas[known.area].impact }];

  // Ignore quoted names such as manewr „Wyrzuć dublet na kościach”.
  const description = rank.description.replace(/„[^”]*”|“[^”]*”|"[^"]*"|«[^»]*»/gu, " ").replace(/\s+/g, " ");
  return candidates.flatMap(({ area, patterns, reason }) =>
    patterns.some(pattern => pattern.test(description))
      ? [{ area, status: "candidate" as const, reason, impact: areas[area].impact }]
      : []);
}

/** Report specific omissions visible in valid flat records; wrapped effects
 * require contextual review and are deliberately left out of this check. */
export function inspectIncompleteEffects(description: string, effects: Effect[]): string[]
{
  const text = description.replace(/\s+/g, " ");
  if (effects.length && effects.every(effect => effect.type === "stat"))
  {
    if (/przeciw celowi za każde obrażenie od celu/iu.test(text))
      return ["Płaska premia do uniku nie uwzględnia źródła obrażeń, utraty zdrowia, limitu i następnej rundy."];
    if (/względem jednego wybranego przeciwnika/iu.test(text))
      return ["Premia w zapisie nie jest ograniczona do wskazanego przeciwnika."];
    if (/zastępuje krytyczne pudło/iu.test(text))
      return ["Premia do siły krytyka nie zastępuje krytycznego pudła trafieniem."];
  }
  if (/każdemu atakującemu w odległości/iu.test(text) && effects.some(effect => effect.type === "damage"))
    return ["Brak warunku, kto atakuje i w jakiej odległości się znajduje."];
  if (effects.length && effects.every(effect => effect.type === "damage"))
  {
    if (/atak do \d+ cel[iuó]/iu.test(text))
      return ["Brak wyboru kilku celów i testu trafienia przed naliczeniem obrażeń."];
    if (/podmiot zemsty i traci/iu.test(text))
      return ["Zapis obciąża cel także utratą zdrowia, która należy do wykonawcy."];
    if (/sojusznikom .+ do szarży i .+ inicjatywy/iu.test(text))
      return ["Zapis zadaje obrażenia przeciwnikowi. Brakuje premii sojuszników do szarży i inicjatywy oraz czasu działania."];
    if (/aurę .+ wszystkim w okolicy/iu.test(text))
      return ["Zapis obejmuje jeden cel. Brakuje promienia aury oraz ustalenia wszystkich osób w zasięgu."];
  }
  if (/każdemu ze stada|każdy członek stada/iu.test(text) &&
      effects.length > 0 && effects.every(effect => effect.type === "stat" && effect.mode === "self"))
  {
    const notes = ["W opisie premia obejmuje stado, a wszystkie zapisane efekty dotyczą użytkownika."];
    if (/i \d+ redukcji/iu.test(text) &&
        effects.every(effect => effect.type === "stat" && effect.block === undefined && effect.parry === undefined && effect.protection === undefined && effect.reductionBonus === undefined))
      notes.push("W opisie jest także premia do redukcji. Zapis nie zawiera modyfikatora tej obrony.");
    if (/tylko jedno na rundę/iu.test(text))
      notes.push("Zapis premii osobistej nie odwzorowuje limitu użycia reguły stada na rundę.");
    return notes;
  }

  if (/dodać wybraną (?:widmową )?kość obrażeń[^.]*odejmuje[^.]*precyzji/iu.test(text) &&
      effects.length > 0 && effects.every(effect => effect.type === "damage"))
    return ["Zapis zawiera stałe kości obrażeń. Brakuje wyboru jednej kości i powiązanej kary do Precyzji."];

  return [];
}
