import type { CastTime } from "@/domain/characters/Castable";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";

type WarriorManeuverReview = Readonly<{
  name: string;
  grade: number;
  castTime: CastTime;
  cooldown: number;
  original: string;
  proposal: string;
  rule: NonNullable<ManeuverDefinition["warrior"]>;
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

/** Project an unassessed catalog rank when creating a new duel snapshot. */
export function prepareWarriorManeuver(maneuver: ManeuverDefinition): ManeuverDefinition
{
  if (maneuver.effects.length || maneuver.simulatable != null || maneuver.unsupportedReason != null)
    return maneuver;

  const review = warriorManeuverReviews.find(rank => rank.name === maneuver.name && rank.grade === maneuver.grade);
  if (!review)
  {
    if (!warriorManeuverReviews.some(rank => rank.name === maneuver.name)) return maneuver;
    return omitWarriorManeuver(maneuver);
  }

  if ((maneuver.description !== review.original && maneuver.description !== review.proposal) ||
    maneuver.castTime !== review.castTime || maneuver.cooldown !== review.cooldown ||
    maneuver.cost.castTime !== review.castTime || maneuver.cost.essence != null || maneuver.hardRequirements.length)
    return omitWarriorManeuver(maneuver);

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
