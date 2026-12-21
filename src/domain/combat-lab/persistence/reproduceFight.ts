/**
 * Reproduce a single fight from a saved simulation. Because the engine is
 * deterministic within a rules version, the stored configuration and seed
 * can reconstruct a log only when the matching rules are available.
 */

import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { resolvePolicy } from "@/domain/combat-lab/engine/ai/resolvePolicy";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";

export { resolvePolicy as resolveSavedPolicy };

export function canReplay(configuration: SavedSimulationConfiguration): boolean
{
  return configuration.rulesVersion === COMBAT_RULES_VERSION && configuration.a.id !== configuration.b.id;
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
