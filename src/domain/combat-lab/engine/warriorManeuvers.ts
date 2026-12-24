import type { CastTime } from "@/domain/characters/Castable";
import type { RankedRequirement, Requirement } from "@/domain/requirements/Requirement";
import { requirementsEqual } from "@/domain/requirements/applyStructuredRequirement";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { previousShortDescription, revisedWarriorManeuverDescription, shortOncePerFightDescription } from "./warriorManeuverDescriptions";
import { priorityRanks, profileRanks } from "./profileRanks";

export type WarriorManeuverReview = Readonly<{
  name: string;
  grade: number;
  castTime: CastTime;
  cooldown: number;
  original: string;
  editorial?: string;
  previousProposal?: string;
  tags?: readonly string[];
  proposal: string;
  rule: NonNullable<ManeuverDefinition["warrior"]>;
  structuredRequirements?: readonly Requirement[];
  // W8 legacy projection predates learning-context checks.
  revisedLearningRequirements?: readonly Requirement[];
  duelOmissionReason?: string;
}>;

const preciseStrikeDice = [
  "jedną kość obrażeń",
  "jedną kość broni lub jedną kość obrażeń",
  "kość broni i kość obrażeń",
  "dwie dowolne kości",
] as const;

function fencingOrCunning(value: number): Requirement
{
  return { kind: "anyOf", options: [greaterFencing(value), greaterCunning(value)] };
}

/** The W1 rank inventory and the two historical wordings. */
export const warriorManeuverReviews: readonly WarriorManeuverReview[] = [
  ...[1, 2, 3].map(grade => ({
    name: "Odwet", grade, castTime: "Standardowa" as const, cooldown: 3, rule: "revenge" as const,
    revisedLearningRequirements: [],
    original: `Dodaje +${grade} do obrażeń ataku wymierzonego w osobę, która zadała obrażenia podmiotowi (po redukcji).`,
    proposal: `Jeśli przeciwnik odebrał ci PŻ, dodaj +${grade} do obrażeń ataku fizycznego wręcz lub dystansowego przeciw niemu. Kolejny Odwet przeciw temu samemu przeciwnikowi wymaga, by znów odebrał ci PŻ.`,
  })),
  ...[2, 3, 5].map((fencing, index) => ({
    name: "Garda", grade: index + 1, castTime: "Natychmiastowa" as const, cooldown: 7 - index, rule: "guard" as const,
    revisedLearningRequirements: [greaterFencing(fencing)],
    original: "Dodaje fechtunek do parowania, zabiera tyle samo obrażeń w następnym ataku.",
    proposal: "Do końca rundy dodaj do parowania aktualną wartość Fechtunku wraz z jego premią, bez premii do testu. Zmniejsz obrażenia najbliższego własnego ataku fizycznego o tę samą wartość. Kara obowiązuje także po końcu rundy. Zużywa ją również chybienie.",
  })),
  {
    name: "Zapał Wojownika", grade: 1, castTime: "Standardowa", cooldown: 4, rule: "zeal",
    revisedLearningRequirements: [greaterFencing(2)],
    original: "Dodaje +1 do obrażeń kości broni i kości obrażeń.",
    proposal: "W ataku fizycznym wręcz lub dystansowym dodaj +1 do obrażeń za każdą rzuconą kość broni i każdą rzuconą kość obrażeń. Liczą się obie bronie oraz kości widmowe i dodatkowe. Premia sumuje się ze Skupieniem na Broni.",
  },
  {
    name: "Echo Ciosu", grade: 1, castTime: "Standardowa", cooldown: 4, rule: "echo",
    revisedLearningRequirements: [fencingOrCunning(2)],
    original: "Wybierasz kostkę i rzucasz dwiema takimi kostkami; bierzesz lepszy wynik.",
    proposal: "Przed rzutem obrażeń w ataku fizycznym wręcz lub dystansowym wybierz jedną kość broni lub obrażeń, także widmową lub dodatkową. Rzuć dwiema takimi samymi kośćmi i użyj wyższego wyniku.",
  },
  ...preciseStrikeDice.map((dice, index) => ({
    name: "Precyzyjny Cios", grade: index + 1, castTime: "Nadnatychmiastowa" as const, cooldown: 8,
    rule: "preciseStrike" as const,
    revisedLearningRequirements: [fencingOrCunning([3, 5, 6, 8][index]!)],
    original: `Możesz przerzucić ${dice}.`,
    proposal: `Po rzucie obrażeń w ataku fizycznym wręcz lub dystansowym, przed rozliczeniem obrony, możesz przerzucić ${dice}. W dozwolonej kategorii możesz wybrać także kości widmowe i dodatkowe. Obowiązuje nowy wynik, nawet jeśli jest gorszy.`,
  })),
];

type StructuredWarriorManeuverReview = WarriorManeuverReview & Readonly<{
  structuredRequirements: readonly Requirement[];
}>;

function greaterFencing(value: number): RankedRequirement
{
  return { kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value };
}

function shieldGrade(value: number): RankedRequirement
{
  return { kind: "ranked", group: "equipment", targetKey: "shield", value };
}

const sweepingTargets = ["dodatkowego wroga", "dwóch dodatkowych wrogów", "trzech dodatkowych wrogów"] as const;

/** The W9 review covers ten ranks from the same frozen catalog. */
export const w9WarriorManeuverReviews: readonly StructuredWarriorManeuverReview[] = [
  ...[2, 2, 3].map((minimumShield, index): StructuredWarriorManeuverReview => ({
    name: "Nagła Zasłona", grade: index + 1, castTime: "Natychmiastowa", cooldown: 0, rule: "suddenCover",
    original: `Dodaje ${index + 1} redukcji tarczy oraz +1 do testu refleksu przeciw atakowi strzeleckiemu.`,
    proposal: "Gdy używasz tarczy, raz na walkę możesz wykonać ten manewr w odpowiedzi na atak, który możesz zablokować, albo na fizyczny atak strzelecki."
      + " Do końca rundy dodaj +1 do testów Refleksu przeciw fizycznym atakom strzeleckim"
      + ` oraz +${index + 1} do zwykłego bloku tarczy przeciw atakom, które można zablokować.`,
    structuredRequirements: [shieldGrade(minimumShield)],
  })),
  ...[0, 1, 2].map((bonus): StructuredWarriorManeuverReview => ({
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
  ...sweepingTargets.map((targets, index): StructuredWarriorManeuverReview => ({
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

const shieldAttackRanks = [
  { originalStrength: "siły-1", originalMargin: "przewagi w teście spornym", modifier: " z karą −1", minimumShield: 2 },
  { originalStrength: "siły", originalMargin: "przewagi w teście spornym", modifier: "", minimumShield: 3 },
  { originalStrength: "siły+1", originalMargin: "różnicy w wygranym teście spornym", modifier: " z premią +1", minimumShield: 3 },
] as const;

/** The W10 review covers eleven ranks from the frozen W1 catalog. */
export const w10WarriorManeuverReviews: readonly StructuredWarriorManeuverReview[] = [
  {
    name: "Rycerski Ruch", grade: 1, castTime: "Standardowa", cooldown: 0, rule: "knightlyMove",
    original: "Dodaje 1 kość broni.",
    proposal: "Raz na walkę wybierz jedną broń użytą w najbliższym ciosie wręcz."
      + " Do tego ciosu dodaj jedną kość wybranej broni z jej premiami, krytykiem i właściwością widmową, jeśli ją ma."
      + " Niewrażliwość działa na tę kość na zwykłych zasadach.",
    structuredRequirements: [{ kind: "rankless", text: "klasa rycerz" }, greaterFencing(5)],
  },
  {
    name: "Zakuty W Stal", grade: 1, castTime: "Natychmiastowa", cooldown: 0, rule: "steelClad",
    original: "Tracisz 10 redukcji, zyskujesz redukcję równą 1 kości.",
    proposal: "Raz na walkę możesz odpowiedzieć na atak, jeśli masz na sobie ciężką zbroję i co najmniej 10 niewykorzystanych punktów redukcji z pancerza."
      + " Od tego ataku do końca rundy zmniejsz pulę redukcji z pancerza o 10 i zwiększ Niewrażliwość o 1.",
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większa Wytrwałość", value: 5 },
      { kind: "ranked", group: "equipment", targetKey: "armor.ciężka", value: 1 },
    ],
  },
  ...shieldAttackRanks.map(({ originalStrength, originalMargin, modifier, minimumShield }, index): StructuredWarriorManeuverReview => ({
    name: "Atak Tarczą", grade: index + 1, castTime: "Standardowa", cooldown: 5 - index, rule: "shieldAttack",
    original: `Wygrany test sporny ${originalStrength} vs siła lub zręczność zadaje obrażenia równe 1 + 1 za każde oczko ${originalMargin},`
      + " wygrany test sporny o 8 oczek skutkuje testem obalenia przeciwnika. Skala trudności zachowania równowagi równa jest różnicy oczek.",
    proposal: `Przy ciosie wręcz z używaną tarczą wykonaj test sporny Siły${modifier}. Przed rzutem obrońca wybiera Siłę lub Zręczność.`
      + " Przy remisie lub przegranej wykonaj zwykły cios. Jeśli wygrasz, dodaj do obrażeń tego ciosu 1 oraz 1 za każdy punkt przewagi."
      + " Przy przewadze co najmniej 8 punktów po rozliczeniu ciosu obrońca wykonuje test równowagi o ST równym przewadze, nawet jeśli cios nie zadał obrażeń."
      + " Wykonuje rzut z karty za Zachowanie Równowagi, a bez tej umiejętności rzuca k6 bez premii."
      + " Jeśli nie przekroczy ST, zostaje obalony.",
    structuredRequirements: [shieldGrade(minimumShield)],
  })),
  ...[2, 3, 4].map((block, index): StructuredWarriorManeuverReview => ({
    name: "Podkulenie Ogona", grade: index + 1, castTime: "Standardowa", cooldown: 5, rule: "tailTuck",
    original: `Dodaje ${block} redukcji z tarczy.`,
    previousProposal: "Gdy używasz tarczy, możesz wykonać ten manewr jako akcję standardową razem ze zwykłym atakiem."
      + ` Do końca rundy dodaj +${block} do bloku tarczy. Premia sumuje się z Nagłą Zasłoną.`,
    proposal: "Gdy używasz tarczy, możesz połączyć ten manewr ze zwykłym atakiem."
      + ` Do końca rundy dodaj +${block} do bloku tarczy. Premia sumuje się z Nagłą Zasłoną.`,
    structuredRequirements: [shieldGrade(block)],
  })),
  ...[6, 5, 4].map((cooldown, index): StructuredWarriorManeuverReview => ({
    name: "Garda Pięściarza", grade: index + 1, castTime: "Natychmiastowa", cooldown, rule: "boxerGuard",
    original: "Dodaje walke wręcz do parowania, zabiera tyle samo obrażeń w następnym ataku. Tylko przeciw walce wręcz.",
    proposal: "Wymaga dodatniej Walki Wręcz z premią. W odpowiedzi na atak bez broni, do końca rundy dodaj do parowania przeciw atakom bez broni aktualną wartość Walki Wręcz z premią do cechy, bez premii do testu."
      + " Zmniejsz obrażenia najbliższego własnego ataku fizycznego o tę samą wartość. Kara obowiązuje także po końcu rundy. Zużywa ją również chybienie.",
    structuredRequirements: [],
  })),
];

function greaterCunning(value: number): RankedRequirement
{
  return { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value };
}

const chooseContestDefense = " Obrońca przed rzutem wybiera Fechtunek lub Fortel.";

/** The W12 review covers fourteen ranks from the frozen W1 catalog. */
export const w12WarriorManeuverReviews: readonly StructuredWarriorManeuverReview[] = [
  {
    name: "Pewny Cios", grade: 1, castTime: "Standardowa", cooldown: 0, rule: "sureBlow",
    original: "Wybierz kość broni lub obrażeń. Minimalne obrażenia zadane przez tę kość są równe randze tej kości. Jeśli wyrzucisz mniej lub tyle samo oczek, co ranga tej kości, nie możesz zadać obrażeń krytycznych.",
    proposal: "Raz na walkę przy ciosie wręcz, także bez broni, wybierz jedną kość broni lub obrażeń spośród pozostałych po odjęciach."
      + " Wybierz przed rzutem. Możesz wskazać kość widmową lub dodatkową."
      + " Jeśli po rozliczeniu przerzutów wynik wybranej kości jest równy jej randze lub niższy, przyjmij wynik równy randze i pomiń krytyk tej kości."
      + " Pozostałe kości rozlicz na zwykłych zasadach.",
    structuredRequirements: [],
  },
  {
    name: "Pewny Strzał", grade: 1, castTime: "Standardowa", cooldown: 5, rule: "sureShot",
    original: "Zmniejsza rangę ataku dystansowego o 1, ale zwiększa precyzję o 1.",
    proposal: "Przy fizycznym strzale zmniejsz rangę kości testu Precyzji o 1, na przykład zmień k8 na k6. Dodaj +1 do tego testu."
      + " Wymagana jest kość testu powyżej k2. Obrażenia strzału rozlicz na zwykłych zasadach.",
    structuredRequirements: [{ kind: "ranked", group: "perks", targetKey: "Większa Precyzja", value: 4 }],
  },
  {
    name: "Stabilny Strzał", grade: 1, castTime: "Standardowa", cooldown: 5, rule: "steadyShot",
    original: "Wykonjesz dwa razy test ataku dystansowego i zsumowany wynik dzielisz na 2 (zaokrąglasz do góry).",
    proposal: "Przy fizycznym strzale wykonaj dwa pełne testy Precyzji. Oblicz średnią obu wyników i zaokrąglij ją w górę."
      + " Użyj tej średniej, aby raz rozliczyć trafienie, a po trafieniu rozlicz obrażenia jednego strzału.",
    structuredRequirements: [{ kind: "ranked", group: "maneuvers", targetKey: "Pewny Strzał", value: 1 }],
  },
  ...[2, 3, 4].map((rounds): StructuredWarriorManeuverReview => ({
    name: "Ustawiczne Ciosy", grade: rounds - 1, castTime: "Standardowa", cooldown: 0, rule: "relentlessBlows",
    original: `Test sporny walki wręcz vs walka wręcz. Wygrany powoduje dodanie 1 obrażenia na ${rounds} rundy. Tylko przeciw walce wręcz.`,
    proposal: "Raz na walkę przy ciosie możesz wykonać test sporny Walki Wręcz przeciw Walce Wręcz, jeśli ty i cel walczycie bez broni."
      + ` Jeśli wygrasz, dodaj +1 do obrażeń tego ciosu oraz każdego kolejnego własnego ciosu bez broni przeciw temu celowi do końca ${rounds}. rundy, licząc bieżącą jako pierwszą.`
      + " Przy remisie lub przegranej wykonaj zwykły cios.",
    structuredRequirements: [],
  })),
  ...[1, 3, 5].map((bonus, index): StructuredWarriorManeuverReview => ({
    name: "Finta", grade: index + 1, castTime: "Standardowa", cooldown: 3, rule: "feint",
    original: `Wygrany test sporny fortelu +${bonus} vs fechtunek/fortelem zadaje obrażenia równe 1 za każde oczko różnicy.`,
    proposal: `Przy ciosie wręcz wykonaj test sporny Fortelu z premią +${bonus}.` + chooseContestDefense
      + " Jeśli wygrasz, dodaj do obrażeń tego ciosu 1 za każdy punkt przewagi. Przy remisie lub przegranej wykonaj zwykły cios.",
    structuredRequirements: [greaterCunning(index + 4)],
  })),
  {
    name: "Podstępne Kopnięcie", grade: 1, castTime: "Natychmiastowa", cooldown: 4, rule: "trickKick",
    original: "Wygrany test sporny fortelu z fechtunek lub fortel dodaje 2 dmg.",
    proposal: "Przed własnym ciosem wręcz możesz wydać fizyczną akcję natychmiastową na test sporny Fortelu." + chooseContestDefense
      + " Jeśli wygrasz, dodaj +2 do obrażeń tego ciosu. Przy remisie lub przegranej wykonaj cios bez tej premii. Możesz połączyć manewr z Fintą.",
    structuredRequirements: [greaterCunning(3)],
  },
  ...[2, 3, 4].map((strength): StructuredWarriorManeuverReview => ({
    name: "Rozpłatanie", grade: strength - 1, castTime: "Standardowa", cooldown: 7 - strength, rule: "cleave",
    original: "Cios zadaje dodatkowe 10% obrażeń zaokrąglone do dołu.",
    proposal: "Przy ciosie wręcz oblicz 10% całych obrażeń ciosu, w tym premii i krytyków, przed rozliczeniem obrony."
      + " Zaokrąglij tę premię w dół i dodaj ją do obrażeń tego samego ciosu.",
    structuredRequirements: [{ kind: "ranked", group: "characteristics", targetKey: "strength", value: strength }],
  })),
  {
    name: "Szczwany Ruch", grade: 1, castTime: "Natychmiastowa", cooldown: 0, rule: "cunningMove",
    original: "Dodaje fortel do redukcji.",
    proposal: "Raz na walkę możesz odpowiedzieć na atak, przed którym chroni redukcja ogólna, w tym na fizyczny strzał."
      + " Wymaga dodatniego Fortelu z premią do cechy, bez premii do testu."
      + " Dodaj tę wartość do pozostałej puli redukcji ogólnej i korzystaj z premii od bieżącego ataku do końca rundy.",
    structuredRequirements: [greaterCunning(5)],
  },
];

const catalogRanks = [
  ...warriorManeuverReviews, ...w9WarriorManeuverReviews, ...w10WarriorManeuverReviews, ...w12WarriorManeuverReviews,
];

const currentRanks = [...catalogRanks, ...profileRanks, ...priorityRanks];

export function hasReviewedRequirements(maneuver: ManeuverDefinition, expected: readonly Requirement[] | undefined): boolean
{
  if (!expected) return true;
  const actual = maneuver.structuredRequirements ?? [];
  return actual.length === expected.length && expected.every(requirement => actual.some(candidate => requirementsEqual(requirement, candidate)));
}

/** Preserve wording, numbers, signs and punctuation. Normalize presentation only. */
export function normalizeDescription(text: string): string
{
  return text.normalize("NFC").trim().replace(/\s+/gu, " ").replace(/−(?=\d)/gu, "-");
}

function matchReviewedDescription(description: string, review: WarriorManeuverReview)
{
  const text = normalizeDescription(description);
  if (text === normalizeDescription(review.original) || text === normalizeDescription(review.proposal) ||
    (review.previousProposal && text === normalizeDescription(review.previousProposal)) ||
    (review.editorial && text === normalizeDescription(review.editorial)))
    return { description: review.proposal, requirements: review.structuredRequirements };

  const revised = revisedWarriorManeuverDescription(review.rule, review.grade);
  if (revised && text === normalizeDescription(revised))
    return { description: revised, requirements: review.revisedLearningRequirements ?? review.structuredRequirements };

  const short = shortOncePerFightDescription(review.rule, review.grade);
  const previous = previousShortDescription(review.rule, review.grade);
  if (short && (text === normalizeDescription(short) || (previous && text === normalizeDescription(previous))))
    return { description: short, requirements: review.structuredRequirements };
}

/** Project an unassessed catalog rank when creating a new duel snapshot. */
export function prepareWarriorManeuver(maneuver: ManeuverDefinition, catalogOnly = false): ManeuverDefinition
{
  if (maneuver.effects.length || maneuver.simulatable != null || maneuver.unsupportedReason != null)
    return maneuver;

  const reviewedRanks = catalogOnly ? catalogRanks : currentRanks;
  const review = reviewedRanks.find(rank => rank.name === maneuver.name && rank.grade === maneuver.grade);
  if (!review)
  {
    if (!reviewedRanks.some(rank => rank.name === maneuver.name)) return maneuver;
    return omitWarriorManeuver(maneuver);
  }

  const wording = matchReviewedDescription(maneuver.description, review);
  const tagsMatch = !review.tags || (review.tags.length === maneuver.tags.length && review.tags.every(tag => maneuver.tags.includes(tag)));
  if (!wording || !tagsMatch || maneuver.castTime !== review.castTime || maneuver.cooldown !== review.cooldown ||
    maneuver.cost.castTime !== review.castTime || maneuver.cost.essence != null || maneuver.hardRequirements.length ||
    !hasReviewedRequirements(maneuver, wording.requirements))
    return omitWarriorManeuver(maneuver);

  if (review.duelOmissionReason)
    return {
      ...maneuver, description: wording.description, warrior: review.rule,
      simulatable: false, unsupportedReason: review.duelOmissionReason,
    };

  if (maneuver.warrior === review.rule && maneuver.description === wording.description) return maneuver;
  return { ...maneuver, description: wording.description, warrior: review.rule };
}

export function omitWarriorManeuver(maneuver: ManeuverDefinition): ManeuverDefinition
{
  const omitted = {
    ...maneuver, simulatable: false,
    unsupportedReason: "Ranga, opis, czas wykonania, odnowienie, koszt lub warunki użycia wymagają ponownego sprawdzenia.",
  };
  delete omitted.warrior;
  return omitted;
}
