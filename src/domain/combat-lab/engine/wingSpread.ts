import { statEffectToProfile } from "../effects/statBuff";
import type { CombatantRuntime } from "./CombatState";

export const WING_SPREAD_RESISTANCE = 2;
export const WING_SPREAD_INITIATIVE_DELTA = -1;

export function declareWingSpread(actor: CombatantRuntime, legacyInitiative = false)
{
  const profile = statEffectToProfile({
    type: "stat", mode: "self", resistance: WING_SPREAD_RESISTANCE, duration: 1, roundEnd: true,
  });
  actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true });
  if (legacyInitiative)
    actor.legacyWingSpreadPenalty = (actor.legacyWingSpreadPenalty ?? 0) - WING_SPREAD_INITIATIVE_DELTA;
  actor.initiativeRoll += WING_SPREAD_INITIATIVE_DELTA;
  return { resistance: WING_SPREAD_RESISTANCE, initiativeDelta: WING_SPREAD_INITIATIVE_DELTA,
    ...(!legacyInitiative && { resetsOnStandUp: true as const }),
  };
}
