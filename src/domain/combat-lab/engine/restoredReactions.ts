import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { statEffectToProfile } from "../effects/statBuff";
import { activeBuffProfiles, type CombatantRuntime } from "./CombatState";
import { DEVIL_AEGIS_COST, VAMPIRE_BARRIER_POINTS } from "./restoredRules";

const DEVIL_AEGIS_IMMUNITY = 1;
const devilAegisDefense = statEffectToProfile({ type: "stat", mode: "self", immunity: DEVIL_AEGIS_IMMUNITY, duration: 1 });

/** Record the grant after the reaction has paid its action and essence costs. */
export function applyRestoredReaction(runtime: CombatantRuntime, marker: ManeuverDefinition["warrior"])
{
  if (marker === "vampireBarrier")
  {
    const remaining = (runtime.temporaryBarrier ?? 0) + VAMPIRE_BARRIER_POINTS;
    runtime.temporaryBarrier = remaining;
    runtime.barrier += VAMPIRE_BARRIER_POINTS;
    return { vampireBarrier: { gained: VAMPIRE_BARRIER_POINTS, remaining } };
  }
  if (marker === "devilAegis")
    return { devilAegis: { immunity: DEVIL_AEGIS_IMMUNITY, costEssence: DEVIL_AEGIS_COST, remainingEssence: runtime.resources.essence } };
  return {};
}

export function expireTemporaryBarrier(runtime: CombatantRuntime): void
{
  if (!runtime.temporaryBarrier) return;
  runtime.barrier -= runtime.temporaryBarrier;
  runtime.temporaryBarrier = 0;
}

/** Use the extra immunity only when evaluating the triggering attack. */
export function attackDefenseProfiles(runtime: CombatantRuntime, aegisActive = false, incomingUnarmed = false)
{
  const profiles = activeBuffProfiles(runtime, undefined, incomingUnarmed);
  if (aegisActive) profiles.push(devilAegisDefense);
  return profiles;
}
