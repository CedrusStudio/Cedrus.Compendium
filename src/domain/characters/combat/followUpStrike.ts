type WeaponRolls = readonly (readonly [face: number, critical: boolean])[];

export type FollowUpStrikeRoll = { grade: number; roll: number };

/** A single exact pair within one weapon is the supported case. */
export function followUpStrikeTrigger(leading: WeaponRolls, secondary: WeaponRolls): "none" | "single" | "manual"
{
  const occurrences = new Map<number, number[]>();
  for (const [weapon, rolls] of [leading, secondary].entries())
  {
    for (const [face] of rolls)
    {
      const matches = occurrences.get(face);
      if (matches) matches.push(weapon);
      else occurrences.set(face, [weapon]);
    }
  }

  const repeated = [...occurrences.values()].filter(matches => matches.length > 1);
  if (!repeated.length) return "none";
  const [pair] = repeated;
  return repeated.length === 1 && pair.length === 2 && pair[0] === pair[1] ? "single" : "manual";
}

/** Rank 1/2/3 grants a k4/k6/k8 damage die. */
export function followUpStrikeDamageGrade(rank: number | undefined): number | undefined
{
  return rank !== undefined && Number.isInteger(rank) && rank >= 1 && rank <= 3 ? rank + 1 : undefined;
}
