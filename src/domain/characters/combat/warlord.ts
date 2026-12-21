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

/** A name alone is not sufficient to install an effect on a custom mode. */
export function reviewedWarlord(rank: Pick<Perk, "name" | "grade" | "description">): boolean
{
  if (rank.name !== "Postawa Wojmistrza") return false;
  const pair = warlordBonuses(rank.grade, "attack");
  if (!pair) return false;
  const text = rank.grade === 1 ? "Dodaje 1 obrażenie i 1 redukcji."
    : `Dodaje ${pair.damage} obrażeń i ${pair.reduction} redukcji lub ${pair.damage} redukcji i ${pair.reduction} obrażeń. Ustalane przed wejściem w postawę.`;
  return rank.description?.trim().replace(/\s+/g, " ") === text;
}
