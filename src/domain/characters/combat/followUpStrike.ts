type WeaponRolls = readonly (readonly [face: number, critical: boolean])[];

export type FollowUpStrikeRoll = { grade: number; roll: number };

/** One natural pair anywhere among the retained weapon dice. Old fights required an exact same-weapon pair. */
export function followUpStrikeTrigger(
  leading: WeaponRolls, secondary: WeaponRolls, legacyPairs = false,
): "none" | "single" | "manual"
{
  const firstWeapon = new Map<number, number>();
  let foundPair = false;
  for (const [weapon, rolls] of [leading, secondary].entries())
  {
    for (const [face] of rolls)
    {
      const previous = firstWeapon.get(face);
      if (previous === undefined) firstWeapon.set(face, weapon);
      else
      {
        if (!legacyPairs) return "single";
        if (foundPair || previous !== weapon) return "manual";
        foundPair = true;
      }
    }
  }

  return foundPair ? "single" : "none";
}

/** Rank 1/2/3 grants a k4/k6/k8 damage die. */
export function followUpStrikeDamageGrade(rank: number | undefined): number | undefined
{
  return rank !== undefined && Number.isInteger(rank) && rank >= 1 && rank <= 3 ? rank + 1 : undefined;
}
