/**
 * Reproduce a single fight from a saved simulation. Because the engine is
 * deterministic within a rules version, the stored configuration and seed
 * can reconstruct a log only when the matching rules are available.
 */

import { COMBAT_RULES_VERSION, DUEL_6_RULES_VERSION, DUEL_7_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { resolvePolicy } from "@/domain/combat-lab/engine/ai/resolvePolicy";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";

export { resolvePolicy as resolveSavedPolicy };

function hasReplayIdentity(snapshot: CombatantSnapshot): boolean
{
  return typeof snapshot?.id === "string" && snapshot.id.trim() !== "" && Array.isArray(snapshot.maneuvers);
}

/** Duel-6 replays use frozen effects. A warrior marker requires duel-7. */
export function isDuel6CompatibleSnapshot(snapshot: CombatantSnapshot): boolean
{
  return hasReplayIdentity(snapshot) && snapshot.maneuvers.every(maneuver =>
    maneuver != null && typeof maneuver === "object" && !("warrior" in maneuver));
}

/** A saved duel-7 may already include the five W8 markers. Keep its exact choices. */
function isDuel7CompatibleSnapshot(snapshot: CombatantSnapshot): boolean
{
  return hasReplayIdentity(snapshot) && snapshot.maneuvers.every(m => m != null && typeof m === "object" &&
    (!("warrior" in m) || m.warrior === "revenge" || m.warrior === "guard" || m.warrior === "zeal" ||
      m.warrior === "echo" || m.warrior === "preciseStrike"));
}

export function canReplay(configuration: SavedSimulationConfiguration): boolean
{
  const { a, b, rulesVersion } = configuration;
  if (a?.id === b?.id) return false;

  if (rulesVersion === COMBAT_RULES_VERSION)
    return hasReplayIdentity(a) && hasReplayIdentity(b);

  if (rulesVersion === DUEL_7_RULES_VERSION)
    return isDuel7CompatibleSnapshot(a) && isDuel7CompatibleSnapshot(b);

  return rulesVersion === DUEL_6_RULES_VERSION && isDuel6CompatibleSnapshot(a) && isDuel6CompatibleSnapshot(b);
}

/**
 * Rebuild the `CombatLog` for the fight at `seed` within a saved run's seed
 * range. Pass `configuration.seedStart + i` to get the i-th fight of the run.
 */
export function reproduceFight(configuration: SavedSimulationConfiguration, seed: number): CombatLog
{
  if (!canReplay(configuration)) throw new Error("Simulation requires a matching rules version and distinct participants.");
  return runCombat(configuration.a, configuration.b, {
    seed,
    policyA: resolvePolicy(configuration.policyA),
    policyB: resolvePolicy(configuration.policyB),
    maxRounds: configuration.maxRounds,
    distanceST: configuration.distanceST,
  });
}
