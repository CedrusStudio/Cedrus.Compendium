export const DEVIL_AEGIS_COST = 10;
export const VAMPIRE_BARRIER_POINTS = 10;

export const restoredRules = ["snakeMove", "wingSpread", "vampireBarrier", "devilAegis"] as const;
export type RestoredRule = typeof restoredRules[number];

export function isRestoredRule(value: unknown): value is RestoredRule
{
  return restoredRules.some(rule => rule === value);
}
