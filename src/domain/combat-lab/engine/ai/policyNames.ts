/** A reserved script step to decline the next offered reaction window. */
export const HOLD_REACTION = "Wstrzymaj reakcję";

/** Stable identifiers shared by saved configurations, workers and the strategy selector. */
export const TACTICAL_POLICY_NAMES = ["aggressive", "tacticalDefense", "balanced", "control", "conserve"] as const;
export type TacticalPolicyName = typeof TACTICAL_POLICY_NAMES[number];

export function isTacticalPolicyName(name: string): name is TacticalPolicyName
{
  return TACTICAL_POLICY_NAMES.some(candidate => candidate === name);
}
