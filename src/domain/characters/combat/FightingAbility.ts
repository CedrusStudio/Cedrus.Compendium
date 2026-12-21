/** Zero HP requires both positive reserves. The lower boundary is inclusive. */
export type FightingReserves = { lethalHealth: number; lethalRounds: number };

export function eliminationThreshold({ lethalHealth, lethalRounds }: FightingReserves): number
{
  return lethalHealth > 0 && lethalRounds > 0 ? -lethalHealth - 1 : 0;
}

export function canKeepFighting(reserves: FightingReserves, hp: number, turnsSpent: number): boolean
{
  return hp > 0 || (hp > eliminationThreshold(reserves) && turnsSpent < reserves.lethalRounds);
}
