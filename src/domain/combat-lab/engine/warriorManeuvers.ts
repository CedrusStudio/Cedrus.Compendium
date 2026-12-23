import type { CastTime } from "@/domain/characters/Castable";
import type { RankedRequirement, Requirement } from "@/domain/requirements/Requirement";
import { requirementsEqual } from "@/domain/requirements/applyStructuredRequirement";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";

type WarriorManeuverReview = Readonly<{
  name: string;
  grade: number;
  castTime: CastTime;
  cooldown: number;
  original: string;
  proposal: string;
  rule: NonNullable<ManeuverDefinition["warrior"]>;
  structuredRequirements?: readonly Requirement[];
  duelOmissionReason?: string;
}>;

const preciseStrikeDice = [
  "jedną kość obrażeń",
  "jedną kość broni lub jedną kość obrażeń",
  "kość broni i kość obrażeń",
  "dwie dowolne kości",
] as const;

/** The W1 rank inventory and the full wording accepted for a new snapshot. */
export const warriorManeuverReviews: readonly WarriorManeuverReview[] = [
  ...[1, 2, 3].map(grade => ({
    name: "Odwet", grade, castTime: "Standardowa" as const, cooldown: 3, rule: "revenge" as const,
    original: `Dodaje +${grade} do obrażeń ataku wymierzonego w osobę, która zadała obrażenia podmiotowi (po redukcji).`,
    proposal: `Jeśli przeciwnik odebrał ci PŻ, dodaj +${grade} do obrażeń ataku fizycznego wręcz lub dystansowego przeciw niemu. Kolejny Odwet przeciw temu samemu przeciwnikowi wymaga, by znów odebrał ci PŻ.`,
  })),
  ...[7, 6, 5].map((cooldown, index) => ({
    name: "Garda", grade: index + 1, castTime: "Natychmiastowa" as const, cooldown, rule: "guard" as const,
    original: "Dodaje fechtunek do parowania, zabiera tyle samo obrażeń w następnym ataku.",
    proposal: "Do końca rundy dodaj do parowania aktualną wartość Fechtunku wraz z jego premią, bez premii do testu. Zmniejsz obrażenia najbliższego własnego ataku fizycznego o tę samą wartość. Kara obowiązuje także po końcu rundy. Zużywa ją również chybienie.",
  })),
  {
    name: "Zapał Wojownika", grade: 1, castTime: "Standardowa", cooldown: 4, rule: "zeal",
    original: "Dodaje +1 do obrażeń kości broni i kości obrażeń.",
    proposal: "W ataku fizycznym wręcz lub dystansowym dodaj +1 do obrażeń za każdą rzuconą kość broni i każdą rzuconą kość obrażeń. Liczą się obie bronie oraz kości widmowe i dodatkowe. Premia sumuje się ze Skupieniem na Broni.",
  },
  {
    name: "Echo Ciosu", grade: 1, castTime: "Standardowa", cooldown: 4, rule: "echo",
    original: "Wybierasz kostkę i rzucasz dwiema takimi kostkami; bierzesz lepszy wynik.",
    proposal: "Przed rzutem obrażeń w ataku fizycznym wręcz lub dystansowym wybierz jedną kość broni lub obrażeń, także widmową lub dodatkową. Rzuć dwiema takimi samymi kośćmi i użyj wyższego wyniku.",
  },
  ...preciseStrikeDice.map((dice, index) => ({
    name: "Precyzyjny Cios", grade: index + 1, castTime: "Nadnatychmiastowa" as const, cooldown: 8,
    rule: "preciseStrike" as const,
    original: `Możesz przerzucić ${dice}.`,
    proposal: `Po rzucie obrażeń w ataku fizycznym wręcz lub dystansowym, przed rozliczeniem obrony, możesz przerzucić ${dice}. W dozwolonej kategorii możesz wybrać także kości widmowe i dodatkowe. Obowiązuje nowy wynik, nawet jeśli jest gorszy.`,
  })),
];

type W9WarriorManeuverReview = WarriorManeuverReview & Readonly<{
  structuredRequirements: readonly Requirement[];
}>;

function greaterFencing(value: number): RankedRequirement
{
  return { kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value };
}

const sweepingTargets = ["dodatkowego wroga", "dwóch dodatkowych wrogów", "trzech dodatkowych wrogów"] as const;

/** The W9 review covers ten ranks from the same frozen catalog. */
export const w9WarriorManeuverReviews: readonly W9WarriorManeuverReview[] = [
  ...[2, 2, 3].map((minimumShield, index): W9WarriorManeuverReview => ({
    name: "Nagła Zasłona", grade: index + 1, castTime: "Natychmiastowa", cooldown: 0, rule: "suddenCover",
    original: `Dodaje ${index + 1} redukcji tarczy oraz +1 do testu refleksu przeciw atakowi strzeleckiemu.`,
    proposal: "Gdy używasz tarczy, raz na walkę możesz wykonać ten manewr w odpowiedzi na atak, który możesz zablokować, albo na fizyczny atak strzelecki."
      + " Do końca rundy dodaj +1 do testów Refleksu przeciw fizycznym atakom strzeleckim"
      + ` oraz +${index + 1} do zwykłego bloku tarczy przeciw atakom, które można zablokować.`,
    structuredRequirements: [{ kind: "ranked", group: "equipment", targetKey: "shield", value: minimumShield }],
  })),
  ...[0, 1, 2].map((bonus): W9WarriorManeuverReview => ({
    name: "Przebijające Uderzenie", grade: bonus + 1, castTime: "Standardowa", cooldown: 5 - bonus, rule: "piercingStrike",
    original: `Wygrany test sporny fechtunku${bonus ? ` +${bonus}` : ""} vs ${bonus ? "fechtunek lub fortel" : "fechtunek"} zadaje obrażenia równe 1 za każde 2 oczka różnicy.`,
    proposal: `Przy ciosie wręcz wykonaj test sporny Fechtunku${bonus ? ` z premią +${bonus}` : ""}.`
      + (bonus ? " Obrońca przed rzutem wybiera Fechtunek lub Fortel." : " Obrońca używa Fechtunku.")
      + " Jeśli wygrasz, dodaj do obrażeń tego ciosu 1 za każde pełne 2 punkty przewagi. Przy remisie lub przegranej wykonaj zwykły cios.",
    structuredRequirements: [greaterFencing(bonus + 3)],
  })),
  {
    name: "Tajna Garda", grade: 1, castTime: "Natychmiastowa", cooldown: 0, rule: "secretGuard",
    original: "Podwaja premię z parowania do redukcji.",
    proposal: "Raz na walkę podwój do końca rundy całą aktualną wartość parowania, łącznie z premiami."
      + " Od wyniku odejmij punkty parowania wykorzystane już w tej rundzie.",
    structuredRequirements: [greaterFencing(5), { kind: "rankless", text: "brak gardy fechmistrza" }],
  },
  ...sweepingTargets.map((targets, index): W9WarriorManeuverReview => ({
    name: "Zamaszysty Cios", grade: index + 1, castTime: "Standardowa", cooldown: 1, rule: "sweepingStrike",
    original: `Atakujesz ${targets} w zasięgu. Obrażenia zadane w punkty zdrowia przeciwników są dzielone na pół (zaokrąglane w dół).`,
    proposal: `Zaatakuj ${index === 0 ? "2 cele" : `od 2 do ${index + 2} celów`} w zasięgu. Rzuć kośćmi broni i obrażeń raz dla wszystkich celów.`
      + " Ustal wspólną losową kolejność kości. Dla każdego celu odrzuć od początku tej kolejności tyle kości, ile wynosi jego Niewrażliwość."
      + " Przy odrzucaniu pomiń kości widmowe. Wraz z odrzuconymi kośćmi usuń ich premie i krytyki."
      + " Dla każdego celu, również pierwszego, rozlicz obronę i pełną utratę bariery, a następnie podziel jego utratę PŻ przez dwa i zaokrąglij w dół.",
    structuredRequirements: index === 0 ? [] : [{ kind: "ranked", group: "characteristics", targetKey: "strength", value: 2 * index + 1 }],
    duelOmissionReason: "Pojedynek 1:1 nie obsługuje wielu celów. Otwórz zakładkę „Zamaszysty Cios”, aby rozliczyć wspólny rzut.",
  })),
];

const reviewedRanks = [...warriorManeuverReviews, ...w9WarriorManeuverReviews];

function hasReviewedRequirements(maneuver: ManeuverDefinition, review: WarriorManeuverReview): boolean
{
  const expected = review.structuredRequirements;
  if (!expected) return true;
  const actual = maneuver.structuredRequirements ?? [];
  return actual.length === expected.length && expected.every(requirement => actual.some(candidate => requirementsEqual(requirement, candidate)));
}

/** Project an unassessed catalog rank when creating a new duel snapshot. */
export function prepareWarriorManeuver(maneuver: ManeuverDefinition): ManeuverDefinition
{
  if (maneuver.effects.length || maneuver.simulatable != null || maneuver.unsupportedReason != null)
    return maneuver;

  const review = reviewedRanks.find(rank => rank.name === maneuver.name && rank.grade === maneuver.grade);
  if (!review)
  {
    if (!reviewedRanks.some(rank => rank.name === maneuver.name)) return maneuver;
    return omitWarriorManeuver(maneuver);
  }

  if ((maneuver.description !== review.original && maneuver.description !== review.proposal) ||
    maneuver.castTime !== review.castTime || maneuver.cooldown !== review.cooldown ||
    maneuver.cost.castTime !== review.castTime || maneuver.cost.essence != null || maneuver.hardRequirements.length ||
    !hasReviewedRequirements(maneuver, review))
    return omitWarriorManeuver(maneuver);

  if (review.duelOmissionReason)
    return {
      ...maneuver, description: review.proposal, warrior: review.rule,
      simulatable: false, unsupportedReason: review.duelOmissionReason,
    };

  if (maneuver.warrior === review.rule && maneuver.description === review.proposal) return maneuver;
  return { ...maneuver, description: review.proposal, warrior: review.rule };
}

function omitWarriorManeuver(maneuver: ManeuverDefinition): ManeuverDefinition
{
  const omitted = {
    ...maneuver, simulatable: false,
    unsupportedReason: "Ranga, opis, czas wykonania, odnowienie, koszt lub warunki użycia wymagają ponownego sprawdzenia.",
  };
  delete omitted.warrior;
  return omitted;
}
