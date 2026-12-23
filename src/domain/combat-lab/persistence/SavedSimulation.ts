/**
 * Persisted shape of a simulation run. Thanks to the engine's determinism we do
 * NOT store fight logs — we store the two combatant snapshots + the seed range,
 * so any individual fight can be reproduced exactly by re-running `runCombat`
 * with `seedStart + i`. That keeps records tiny even for 100k-fight runs and
 * lets Combat Replay open any fight from a saved run.
 *
 * The doc's two concepts map onto one Mongo document:
 *   - "Simulation"       → `configuration` (inputs).
 *   - "SimulationResult" → `result` (aggregated `SimulationSummary`).
 */

import type { Entity } from "@/domain/Entity";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { SimulationSummary } from "@/domain/combat-lab/simulation/RawResult";

/** Serializable reference to an action policy (functions can't be persisted). */
export type SavedPolicy =
{
  /** A tactical profile, built-in strategy or registered plugin name. */
  name: string;
  /** Maneuver-name sequence for the "scripted" policy. */
  sequence?: string[];
  /** Config for a plugin policy. */
  config?: unknown;
};

/** Bump on simulation rule changes, independently of the result's JSON schema. */
export const COMBAT_RULES_VERSION = "duel-14";
export const DUEL_13_RULES_VERSION = "duel-13";
export const DUEL_12_RULES_VERSION = "duel-12";
export const DUEL_11_RULES_VERSION = "duel-11";
export const DUEL_10_RULES_VERSION = "duel-10";
export const DUEL_9_RULES_VERSION = "duel-9";
export const DUEL_8_RULES_VERSION = "duel-8";
export const DUEL_7_RULES_VERSION = "duel-7";
export const DUEL_6_RULES_VERSION = "duel-6";

export type SavedSimulationConfiguration =
{
  /** Absent on historical runs, which retain their original aggregates. */
  rulesVersion?: string;
  a: CombatantSnapshot;
  b: CombatantSnapshot;
  count: number;
  seedStart: number;
  maxRounds?: number;
  distanceST?: number;
  policyA?: SavedPolicy;
  policyB?: SavedPolicy;
};

export type SavedSimulation = Entity &
{
  configuration: SavedSimulationConfiguration;
  result: SimulationSummary;
  createdAt: Date;
  updatedAt: Date;
};

/** List-view row — avoids shipping the full config/result payloads. */
export type SavedSimulationSummaryRow = Pick<SavedSimulation, "id" | "name" | "createdAt" | "updatedAt">;
