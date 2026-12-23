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
    proposal: "Gdy używasz tarczy, możesz wykonać ten manewr jako akcję standardową razem ze zwykłym atakiem."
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

const reviewedRanks = [...warriorManeuverReviews, ...w9WarriorManeuverReviews, ...w10WarriorManeuverReviews];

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
