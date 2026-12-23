import { collectAbilityEvidence } from "@/domain/combat-lab/analysis/abilityEvidence";
import { summarizeFight, type PairedOutcome } from "@/domain/combat-lab/analysis/designer/pairedComparison";
import type { SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";

export type Seat = "A" | "B";

export function measureArm(configuration: SavedSimulationConfiguration, seat: Seat, maneuverId?: string)
{
  const { a, b, count, seedStart } = configuration;
  const placed = seat === "A" ? configuration : {
    ...configuration, a: b, b: a, policyA: configuration.policyB, policyB: configuration.policyA,
  };
  const outcomes: Record<PairedOutcome, number> = {
    eliminationWin: 0, eliminationLoss: 0, timeoutWin: 0, timeoutLoss: 0, draw: 0, unresolved: 0,
  };
  const trace = {
    declared: 0, reactive: 0, effect: 0, capacity: 0, active: 0, failed: 0, cost: 0, interrupted: 0, limited: 0,
  };
  const result = {
    outcomes, trace, uses: 0, usedFights: 0, rounds: 0, hpLost: 0, rivalHpLost: 0,
    lostTurns: 0, rivalLostTurns: 0, winsBySeed: "",
  };
  for (let seed = seedStart; seed < seedStart + count; seed++)
  {
    const log = reproduceFight(placed, seed);
    if (log.seed !== seed) throw new Error("Unpaired seed.");
    // Keep the subject in metric slot A, including when it fought in seat B.
    const metrics = summarizeFight(log, a, b);
    outcomes[metrics.outcome]++;
    result.winsBySeed += metrics.outcome === "eliminationWin" ? "1" : "0";
    result.rounds += metrics.rounds;
    result.hpLost += metrics.hpLost.A;
    result.rivalHpLost += metrics.hpLost.B;
    result.lostTurns += metrics.lostTurns.A;
    result.rivalLostTurns += metrics.lostTurns.B;
    if (!maneuverId) continue;

    const row = collectAbilityEvidence(log, [a, b]).find(entry =>
      entry.combatantId === a.id && entry.kind === "maneuver" && entry.id === maneuverId);
    if (!row) throw new Error("Missing focal rank in the frozen arm.");
    const seen = new Set(row.observations.map(item => item.kind));
    for (const kind of seen) trace[kind]++;
    result.uses += row.observations.filter(item => item.kind === "declared" || item.kind === "reactive").length;
    if (seen.has("declared") || seen.has("reactive")) result.usedFights++;
  }
  return result;
}

export type Arm = ReturnType<typeof measureArm>;
export type Context = {
  rival: number;
  policy: string;
  seat: Seat;
  first: Arm;
  second: Arm;
  neither: Arm;
};

type Option = "first" | "second" | "neither";

function contrast(contexts: Context[], left: Option, right: Option)
{
  const size = contexts[0].first.winsBySeed.length;
  if (size < 2) throw new Error("At least two seed blocks are required.");
  const sums = Array<number>(size).fill(0);
  let gained = 0;
  let lost = 0;
  for (const context of contexts)
  {
    const a = context[left].winsBySeed;
    const b = context[right].winsBySeed;
    if (a.length !== size || b.length !== size || /[^01]/.test(a + b)) throw new Error("Missing outcome.");
    for (let i = 0; i < size; i++)
    {
      const delta = Number(a[i]) - Number(b[i]);
      sums[i] += delta;
      if (delta > 0) gained++;
      if (delta < 0) lost++;
    }
  }
  const mean = (gained - lost) / (size * contexts.length);
  const sumSquares = sums.reduce((total, sum) => total + (sum / contexts.length - mean) ** 2, 0);
  const se = Math.sqrt(sumSquares / (size * (size - 1)));
  return { pp: 100 * mean, se: 100 * se, low: 100 * (mean - 2 * se), high: 100 * (mean + 2 * se), gained, lost };
}

export function estimate(contexts: Context[], price: number)
{
  if (!contexts.length) throw new Error("Empty panel.");
  const count = contexts[0].first.winsBySeed.length;
  const groups = new Set<string>();
  for (const { policy, rival, seat } of contexts)
  {
    const id = JSON.stringify([policy, rival, seat]);
    if (groups.has(id)) throw new Error("Duplicate context.");
    groups.add(id);
  }
  function arm(key: "first" | "second")
  {
    const gain = contrast(contexts, key, "neither");
    const sum = (pick: (row: Arm) => number) => contexts.reduce((n, c) => n + pick(c[key]), 0);
    return {
      gain, perUnit: price > 0 ? gain.pp / price : null,
      uses: sum(r => r.uses), usedFights: sum(r => r.usedFights), effects: sum(r => r.trace.effect),
      capacities: sum(r => r.trace.capacity), failed: sum(r => r.trace.failed),
    };
  }
  const by = (field: "seat" | "policy" | "rival") =>
    Object.fromEntries([...new Set(contexts.map(c => c[field]))].map(value =>
      [value, contrast(contexts.filter(c => c[field] === value), "first", "second").pp]));
  return {
    fightsPerArm: count * contexts.length, gap: contrast(contexts, "first", "second"),
    first: arm("first"), second: arm("second"), seats: by("seat"), strategies: by("policy"), rivals: by("rival"),
  };
}

export type Estimate = ReturnType<typeof estimate>;

export function reviewGates(screen: Estimate, confirmation?: Estimate): string[]
{
  if (!confirmation) return ["screen-only"];
  const leader = confirmation.gap.pp > 0 ? "first" : "second";
  const direction = leader === "first" ? 1 : -1;
  const reasons = [];
  if ([screen, confirmation].some(panel => direction * panel.gap.pp < 10)) reasons.push("threshold");
  if (confirmation.gap.low <= 0 && confirmation.gap.high >= 0) reasons.push("uncertainty");
  for (const group of ["seats", "strategies", "rivals"] as const)
    if (Object.values(confirmation[group]).some(v => direction * v <= 0)) reasons.push(group);
  if (!confirmation.first.usedFights || !confirmation.second.usedFights) reasons.push("no-use");
  if (confirmation[leader].gain.pp <= 0) reasons.push("control");
  return reasons;
}
