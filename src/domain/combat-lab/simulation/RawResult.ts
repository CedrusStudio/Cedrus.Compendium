/**
 * Per-fight outcome extracted from a `CombatLog`, and the aggregated summary
 * over many fights. These are the "Results" entity from the doc — the raw
 * material every analyser (Balance, Matchup, Statistics…) consumes.
 *
 * Pure domain, serializable, versioned so persisted results survive format
 * changes.
 */

import type { CombatEndReason } from "@/domain/combat-lab/engine/CombatLog";
import type { StatusId } from "@/domain/combat-lab/effects/Effect";

/** Cause of an elimination, or "none" when the event is unknown. */
export type DeathCause = "weapon" | "ability" | StatusId | "none";

export type ManeuverUse = {
  side: "A" | "B";
  kind: "maneuver" | "reaction";
  name: string;
  count: number;
};

export type RawResult =
{
  seed: number;
  winnerId: string | null;
  reason: CombatEndReason;
  rounds: number;
  /** Winner's hp at the end (null on draw/timeout with no winner). */
  winnerRemainingHp: number | null;
  /** Single cause retained by the existing per-fight CSV format. */
  deathCause: DeathCause;
  /** One cause per eliminated combatant, including both sides of an elimination draw. */
  eliminationCauses?: DeathCause[];
  maneuverUses?: ManeuverUse[];
  /** How many times each maneuver (by name) was used across the whole fight. */
  maneuverUsage: Record<string, number>;
  /** How many times each spell (by name) was cast across the whole fight. */
  spellUsage?: Record<string, number>;
  schemaVersion: 1;
};

export type SimulationSummary =
{
  count: number;
  /** Combatant id → fraction of fights won (0..1). */
  winRates: Record<string, number>;
  /** One entry per winner. Older summaries contain combined win rates only. */
  winsByMethod?: Record<string, { elimination: number; points: number }>;
  draws: number;
  averageRounds: number;
  /** Mean winner remaining hp across decisive fights. */
  averageWinnerHp: number;
  /** End-reason histogram. */
  reasons: Record<CombatEndReason, number>;
  /** Number of eliminated combatants. Absent in older saved summaries. */
  eliminationCount?: number;
  /** Elimination-cause histogram over eliminated combatants. */
  deathCauses: Record<string, number>;
  /** Aggregate maneuver usage across all fights. */
  maneuverUsage: Record<string, number>;
  /** Counts split by side and whether the maneuver was used as a reaction. */
  maneuverUses?: ManeuverUse[];
  /** Most-used maneuver name (null if none used). */
  mostUsedManeuver: string | null;
  /** Aggregate spell usage across all fights (empty if no casters). */
  spellUsage?: Record<string, number>;
  /** Most-cast spell name (null if none cast). */
  mostUsedSpell?: string | null;
  schemaVersion: 1;
};
