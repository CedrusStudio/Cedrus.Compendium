import type { Perk } from "../Perk";

export type WarlordChoice = "attack" | "defense";

export function warlordBonuses(grade: number, choice?: WarlordChoice)
{
  if (grade === 1) return { damage: 1, reduction: 1 };
  if (!Number.isInteger(grade) || grade < 2 || grade > 5 || !choice) return;
  const higher = grade === 5 ? 6 : grade;
  return choice === "attack"
    ? { damage: higher, reduction: higher - 1 }
    : { damage: higher - 1, reduction: higher };
}

function warlordDescriptions(grade: number)
{
  const pair = warlordBonuses(grade, "attack");
  if (!pair) return;
  const original = grade === 1 ? "Dodaje 1 obrażenie i 1 redukcji."
    : `Dodaje ${pair.damage} obrażeń i ${pair.reduction} redukcji lub ${pair.damage} redukcji i ${pair.reduction} obrażeń. Ustalane przed wejściem w postawę.`;
  if (grade === 1)
  {
    const revised = "Obrażenia +1 raz na trafiony atak fizyczny. Ogólna pula redukcji +1 na rundę.";
    return { original, prior: revised, revised };
  }
  const bonuses =
    ` Wariant obrażeń daje +${pair.damage} do obrażeń i +${pair.reduction} do redukcji. ` +
    `Wariant redukcji daje +${pair.reduction} do obrażeń i +${pair.damage} do redukcji. ` +
    "Premia do obrażeń działa raz na trafiony atak fizyczny. Premia do redukcji zwiększa ogólną pulę na rundę.";
  const prior = "Przed wejściem w postawę wybierz jeden wariant." + bonuses;
  const revised = "Przy wejściu w postawę wybierz wariant. Przy zmianie rangi zachowaj wybór." +
    (grade === 2 ? " Awansując z I na II, wybierz wariant w chwili awansu." : "") + bonuses;
  return { original, prior, revised };
}

export function revisedWarlordDescription(grade: number): string | undefined
{
  return warlordDescriptions(grade)?.revised;
}

/** A name alone is not sufficient to install an effect on a custom mode. */
export function reviewedWarlord(rank: Pick<Perk, "name" | "grade" | "description">): boolean
{
  if (rank.name !== "Postawa Wojmistrza") return false;
  const expected = warlordDescriptions(rank.grade);
  if (!expected) return false;
  const text = rank.description?.trim().replace(/\s+/g, " ");
  return text === expected.original || text === expected.prior || text === expected.revised;
}
