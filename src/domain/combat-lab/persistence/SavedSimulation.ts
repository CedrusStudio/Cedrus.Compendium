/**
 * Persisted shape of a simulation run. Thanks to the engine's determinism we do
 * NOT store fight logs — we store the two combatant snapshots + the seed range,
 * so compatible runs can be replayed with their original rules and seed.
 * Other versions retain the aggregate without simulating a different fight.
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
export const COMBAT_RULES_VERSION = "duel-27";
export const DUEL_26_RULES_VERSION = "duel-26";
export const DUEL_25_RULES_VERSION = "duel-25";
export const DUEL_24_RULES_VERSION = "duel-24";
export const DUEL_23_RULES_VERSION = "duel-23";
export const DUEL_22_RULES_VERSION = "duel-22";
export const DUEL_21_RULES_VERSION = "duel-21";
export const DUEL_20_RULES_VERSION = "duel-20";
export const DUEL_19_RULES_VERSION = "duel-19";
export const DUEL_18_RULES_VERSION = "duel-18";
export const DUEL_17_RULES_VERSION = "duel-17";
export const DUEL_16_RULES_VERSION = "duel-16";
export const DUEL_15_RULES_VERSION = "duel-15";
export const DUEL_14_RULES_VERSION = "duel-14";
export const DUEL_13_RULES_VERSION = "duel-13";
export const DUEL_12_RULES_VERSION = "duel-12";
export const DUEL_11_RULES_VERSION = "duel-11";
export const DUEL_10_RULES_VERSION = "duel-10";
export const DUEL_9_RULES_VERSION = "duel-9";
export const DUEL_8_RULES_VERSION = "duel-8";
export const DUEL_7_RULES_VERSION = "duel-7";
export const DUEL_6_RULES_VERSION = "duel-6";

/** Decision events, per-fight script cursors and paired studies started together in duel-13. */
export function supportsDecisionReplay(version: unknown): boolean
{
  return version === COMBAT_RULES_VERSION || version === DUEL_26_RULES_VERSION || version === DUEL_25_RULES_VERSION || version === DUEL_24_RULES_VERSION || version === DUEL_23_RULES_VERSION || version === DUEL_22_RULES_VERSION || version === DUEL_21_RULES_VERSION || version === DUEL_20_RULES_VERSION || version === DUEL_19_RULES_VERSION || version === DUEL_18_RULES_VERSION || version === DUEL_17_RULES_VERSION || version === DUEL_16_RULES_VERSION || version === DUEL_15_RULES_VERSION || version === DUEL_14_RULES_VERSION || version === DUEL_13_RULES_VERSION;
}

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
