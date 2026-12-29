/**
 * Synergy Analyzer: how much each element of a build contributes to winning,
 * by ablation — run the full build, then re-run with one element removed and
 * measure the drop in win rate against a fixed opponent. A large positive
 * contribution describes this duel and policy. Missing models are reported
 * separately and receive no numeric contribution.
 *
 * Ablates MANEUVERS, SPELLS, the active STANCE/STATE and Perfekcja's second stance — everything the picker
 * lets you choose per run. Talents/buff profiles are baked into the snapshot's
 * stats, so ablating them would need the source character — future. Pairwise
 * synergy (two elements at once) is also future.
 *
 * Pure domain, built on `runSimulation`; deterministic.
 */

import { maneuverOmission, modeOmission, ruleNotes } from "../engine/ruleCoverage";
import type { RuleNote } from "@/domain/characters/combat/complexRules";
import type { CombatantSnapshot, SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { duelParticipants } from "@/domain/combat-lab/engine/participants";
import { runSimulation } from "@/domain/combat-lab/simulation/runSimulation";

export type SynergyElement =
{
  id: string;
  name: string;
  /** Subject's win rate with this element removed. */
  withoutWinRate: number;
  /** baseline − withoutWinRate. Positive = the element helps. */
  contribution: number;
};

export type SynergyReport =
{
  baselineWinRate: number;
  elements: SynergyElement[];
  subjectNotes: RuleNote[];
  opponentNotes: RuleNote[];
  count: number;
};

export type SynergyOptions =
{
  count: number;
  seedStart?: number;
  subjectPolicy?: ActionPolicy;
  opponentPolicy?: ActionPolicy;
  maxRounds?: number;
};

/**
 * Progress covers the baseline and only elements with an executable model.
 */
export function computeSynergy(
  subject: CombatantSnapshot,
  opponent: CombatantSnapshot,
  options: SynergyOptions,
  onProgress?: (done: number, total: number) => void,
): SynergyReport
{
  ({ a: subject, b: opponent } = duelParticipants(subject, opponent));
  const maneuvers = subject.maneuvers.filter(m => !maneuverOmission(m, subject));
  const secondary = maneuvers.some(m => m.warrior === "perfection") ? subject.perfectionStance : undefined;
  const modes = ([
    ["stance", subject.stance],
    ["perfectionStance", secondary],
    ["state", subject.state],
  ] as const).filter((entry): entry is readonly ["stance" | "perfectionStance" | "state", SnapshotMode] =>
    entry[1] !== undefined && !modeOmission(entry[1]));

  const total = maneuvers.length + subject.spells.length + modes.length + 1;
  let done = 0;

  const baselineWinRate = subjectWinRate(subject, opponent, options);
  done += 1;
  onProgress?.(done, total);

  const elements: SynergyElement[] = maneuvers.map(maneuver =>
  {
    const without: CombatantSnapshot = { ...subject, maneuvers: subject.maneuvers.filter(m => m !== maneuver) };
    const withoutWinRate = subjectWinRate(without, opponent, options);
    done += 1;
    onProgress?.(done, total);
    return { id: maneuver.id, name: maneuver.name, withoutWinRate, contribution: baselineWinRate - withoutWinRate };
  });

  // Ablate each spell the same way — a caster's spells are build elements too.
  for (let index = 0; index < subject.spells.length; index++)
  {
    const spell = subject.spells[index]!;
    const without: CombatantSnapshot = { ...subject, spells: subject.spells.filter((_, k) => k !== index) };
    const withoutWinRate = subjectWinRate(without, opponent, options);
    done += 1;
    onProgress?.(done, total);
    elements.push({ id: spell.id, name: spell.name, withoutWinRate, contribution: baselineWinRate - withoutWinRate });
  }

  for (const [slot, mode] of modes)
  {
    const without: CombatantSnapshot = {
      ...subject, [slot]: undefined,
      // The starting stance can be redeclared from the repertoire. The second slot is a separate choice.
      stanceOptions: slot === "stance" ? subject.stanceOptions?.filter(s => s.name !== mode.name) : subject.stanceOptions,
    };
    const withoutWinRate = subjectWinRate(without, opponent, options);
    done += 1;
    onProgress?.(done, total);
    const label = slot === "perfectionStance" ? "Druga postawa" : slot === "stance" ? "Postawa" : "Stan";
    elements.push({
      id: `${slot}:${mode.name}`,
      name: `${label}: ${mode.name} (r${mode.baseGrade})`,
      withoutWinRate,
      contribution: baselineWinRate - withoutWinRate,
    });
  }

  elements.sort((a, b) => b.contribution - a.contribution || a.name.localeCompare(b.name));
  return { baselineWinRate, elements, count: options.count, subjectNotes: ruleNotes(subject, opponent), opponentNotes: ruleNotes(opponent, subject) };
}

function subjectWinRate(subject: CombatantSnapshot, opponent: CombatantSnapshot, options: SynergyOptions): number
{
  const { summary } = runSimulation({
    a: subject,
    b: opponent,
    count: options.count,
    seedStart: options.seedStart ?? 0,
    policyA: options.subjectPolicy,
    policyB: options.opponentPolicy,
    maxRounds: options.maxRounds,
  });
  return summary.winRates[subject.id] ?? 0;
}
