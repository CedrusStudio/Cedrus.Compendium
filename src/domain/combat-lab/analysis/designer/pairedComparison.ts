import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { CombatEvent, CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { canReplay, reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { COMBAT_RULES_VERSION, DUEL_13_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { addManeuverUse, isManeuverUse } from "@/domain/combat-lab/simulation/maneuverUses";
import type { ManeuverUse } from "@/domain/combat-lab/simulation/RawResult";
import { firstPairedDifference, samePairedData, type PairedDifference } from "./pairedEvents";

export type { PairedDifference } from "./pairedEvents";

export const MAX_DESIGNER_PAIRS = 1000;
export const MAX_DESIGNER_ROUNDS = 100;
export const MAX_DESIGNER_SEED = 2_147_483_647;

export type PairedOutcome = "eliminationWin" | "eliminationLoss" | "timeoutWin" | "timeoutLoss" | "draw" | "unresolved";

type Side = ManeuverUse["side"];
type SideTotals = Record<Side, number>;
type CombatEnd = Extract<CombatEvent, { kind: "combatEnd" }>;

export type PairedFightMetrics = {
  rounds: number;
  /** Sum of actual HP decreases, including negative HP. Healing resets current HP for the next hit. */
  hpLost: SideTotals;
  /** Turns explicitly lost to control or standing up after knockdown. */
  lostTurns: SideTotals;
  outcome: PairedOutcome;
  maneuverUses: ManeuverUse[];
};

export type PairedFightRecord = {
  seed: number;
  baseline: PairedFightMetrics;
  variant: PairedFightMetrics;
  difference: PairedDifference | null;
};

export type PairedVariantSummary = {
  /** Fight counts indexed by exact round count. */
  rounds: Record<number, number>;
  hpLost: SideTotals;
  lostTurns: SideTotals;
  outcomes: Record<PairedOutcome, number>;
  maneuverUses: ManeuverUse[];
};

export type PairedComparisonResult = {
  baseline: PairedVariantSummary;
  variant: PairedVariantSummary;
  pairs: PairedFightRecord[];
};

export type PairedFightReplay = {
  baseline: CombatLog;
  variant: CombatLog;
  difference: PairedDifference | null;
};

function validateConfiguration(configuration: SavedSimulationConfiguration): void
{
  const { count, seedStart, maxRounds, rulesVersion } = configuration;

  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_DESIGNER_PAIRS)
    throw new RangeError("Invalid paired comparison count.");
  if (!Number.isSafeInteger(seedStart) || seedStart < 0 || seedStart + count - 1 > MAX_DESIGNER_SEED)
    throw new RangeError("Invalid paired comparison seed range.");
  if (maxRounds === undefined || !Number.isSafeInteger(maxRounds) || maxRounds < 1 || maxRounds > MAX_DESIGNER_ROUNDS)
    throw new RangeError("Invalid paired comparison round limit.");
  if ((rulesVersion !== COMBAT_RULES_VERSION && rulesVersion !== DUEL_13_RULES_VERSION) || !canReplay(configuration))
    throw new Error("Paired comparison requires supported Designer rules and distinct participants.");
}

function validatePair(baseline: SavedSimulationConfiguration, variant: SavedSimulationConfiguration): void
{
  validateConfiguration(baseline);
  validateConfiguration(variant);

  if (baseline.rulesVersion !== variant.rulesVersion)
    throw new Error("Paired comparison requires matching rules versions.");
  if (baseline.count !== variant.count || baseline.seedStart !== variant.seedStart)
    throw new RangeError("Paired comparison requires matching seed ranges.");
  if (baseline.maxRounds !== variant.maxRounds || baseline.distanceST !== variant.distanceST
    || !samePairedData(baseline.b, variant.b) || !samePairedData(baseline.policyB, variant.policyB))
    throw new Error("Paired comparison requires matching opponent, opponent policy, round limit and distance.");
}

function combatEnd(log: CombatLog): CombatEnd
{
  const end = log.events.at(-1);
  if (end?.kind !== "combatEnd") throw new Error("Paired comparison requires a complete combat log.");
  return end;
}

function pairedOutcome(end: CombatEnd, focalId: string): PairedOutcome
{
  if (end.reason === "draw") return "draw";
  if (end.reason === "timeout")
  {
    if (end.winnerId === null) return "unresolved";
    return end.winnerId === focalId ? "timeoutWin" : "timeoutLoss";
  }
  return end.winnerId === focalId ? "eliminationWin" : "eliminationLoss";
}

export function summarizeFight(log: CombatLog, a: CombatantSnapshot, b: CombatantSnapshot): PairedFightMetrics
{
  const sides = new Map<string, Side>([[a.id, "A"], [b.id, "B"]]);
  const currentHp = { A: a.maxHp, B: b.maxHp };
  const hpLost = { A: 0, B: 0 };
  const lostTurns = { A: 0, B: 0 };
  const maneuverUses = new Map<string, ManeuverUse>();

  for (const event of log.events)
  {
    if ("remainingHp" in event)
    {
      const side = sides.get(event.targetId);
      if (side)
      {
        hpLost[side] += Math.max(0, currentHp[side] - event.remainingHp);
        currentHp[side] = event.remainingHp;
      }
    }

    if (event.kind === "pass" && (event.reason === "controlled" || event.reason === "wstawanie po obaleniu"))
    {
      const side = sides.get(event.actorId);
      if (side) lostTurns[side]++;
    }

    if (isManeuverUse(event))
    {
      const side = sides.get(event.actorId);
      if (side) addManeuverUse(maneuverUses, { name: event.maneuverName, side, kind: event.kind, count: 1 });
    }
  }

  const end = combatEnd(log);
  return { rounds: end.rounds, hpLost, lostTurns, outcome: pairedOutcome(end, a.id), maneuverUses: [...maneuverUses.values()] };
}

function summarizeVariant(fights: PairedFightMetrics[]): PairedVariantSummary
{
  const rounds: Record<number, number> = {};
  const hpLost = { A: 0, B: 0 };
  const lostTurns = { A: 0, B: 0 };
  const outcomes = { eliminationWin: 0, eliminationLoss: 0, timeoutWin: 0, timeoutLoss: 0, draw: 0, unresolved: 0 };
  const maneuverUses = new Map<string, ManeuverUse>();

  for (const fight of fights)
  {
    rounds[fight.rounds] = (rounds[fight.rounds] ?? 0) + 1;
    hpLost.A += fight.hpLost.A;
    hpLost.B += fight.hpLost.B;
    lostTurns.A += fight.lostTurns.A;
    lostTurns.B += fight.lostTurns.B;
    outcomes[fight.outcome]++;
    for (const use of fight.maneuverUses) addManeuverUse(maneuverUses, use);
  }

  return { rounds, hpLost, lostTurns, outcomes, maneuverUses: [...maneuverUses.values()] };
}

function runPair(baseline: SavedSimulationConfiguration, variant: SavedSimulationConfiguration, seed: number): PairedFightReplay
{
  const baselineLog = reproduceFight(baseline, seed);
  const variantLog = reproduceFight(variant, seed);
  return { baseline: baselineLog, variant: variantLog, difference: firstPairedDifference(baselineLog, variantLog) };
}

export function reproducePairedFight(
  baseline: SavedSimulationConfiguration,
  variant: SavedSimulationConfiguration,
  seed: number,
): PairedFightReplay
{
  validatePair(baseline, variant);
  if (!Number.isSafeInteger(seed) || seed < baseline.seedStart || seed >= baseline.seedStart + baseline.count)
    throw new RangeError("Seed is outside the paired comparison range.");
  return runPair(baseline, variant, seed);
}

export function comparePairedFights(
  baseline: SavedSimulationConfiguration,
  variant: SavedSimulationConfiguration,
  observe?: (pair: PairedFightReplay) => void,
): PairedComparisonResult
{
  validatePair(baseline, variant);
  const pairs: PairedFightRecord[] = [];
  for (let i = 0; i < baseline.count; i++)
  {
    const seed = baseline.seedStart + i;
    const replay = runPair(baseline, variant, seed);
    observe?.(replay);
    pairs.push({
      seed,
      baseline: summarizeFight(replay.baseline, baseline.a, baseline.b),
      variant: summarizeFight(replay.variant, variant.a, variant.b),
      difference: replay.difference,
    });
  }
  return {
    baseline: summarizeVariant(pairs.map(pair => pair.baseline)),
    variant: summarizeVariant(pairs.map(pair => pair.variant)),
    pairs,
  };
}

/** Count focal eliminations for a single reference build using the same seeds and outcome rules. */
export function countEliminations(configuration: SavedSimulationConfiguration, focalSeat: "A" | "B" = "A"): number
{
  validateConfiguration(configuration);
  const placed = focalSeat === "A" ? configuration : {
    ...configuration, a: configuration.b, b: configuration.a,
    policyA: configuration.policyB, policyB: configuration.policyA,
  };
  let count = 0;
  for (let i = 0; i < configuration.count; i++)
  {
    const log = reproduceFight(placed, configuration.seedStart + i);
    if (pairedOutcome(combatEnd(log), configuration.a.id) === "eliminationWin") count++;
  }
  return count;
}
