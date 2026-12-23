import type { Talent } from "@/domain/characters/Talent";
import { defaultDiceGrade } from "@/domain/diceDefaults";

export type BalanceRoll = Pick<Talent, "grade" | "bonus">;
export const balanceBonuses = [1, 3, 5] as const;
export type BalanceBonus = typeof balanceBonuses[number];

export function recordedBalance(talents: readonly Talent[] = []): BalanceRoll | undefined
{
  const entry = talents.find(t => t.name.trim().toLowerCase() === "zachowanie równowagi" &&
    Number.isSafeInteger(t.grade) && t.grade > 0 && Number.isSafeInteger(t.bonus));
  if (entry) return { grade: entry.grade, bonus: entry.bonus };
}

/** A comparison may fill a missing roll for a single simulation. An entered roll always wins. */
export function balanceForDuel(talents: readonly Talent[], bonus?: BalanceBonus): { balance?: BalanceRoll; balanceVariant?: true }
{
  const recorded = recordedBalance(talents);
  if (recorded) return { balance: recorded };
  if (bonus !== undefined && balanceBonuses.includes(bonus))
    return { balance: { grade: defaultDiceGrade, bonus }, balanceVariant: true };
  return {};
}
