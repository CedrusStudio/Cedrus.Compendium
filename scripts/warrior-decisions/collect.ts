import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { describeEvent } from "@/domain/combat-lab/replay/describeEvent";
import { configurationFor, focalId, initiativeOrders, policyNames, scenarios, seats, seedCount, seedStart, thresholds,
  type Initiative, type PolicyName, type Scenario, type Seat } from "./design";
import { normalizeSeating, readFight, type Fight } from "./receipts";

type Cell = { scenario: Scenario; policy: PolicyName; seat: Seat; initiative: Initiative };
type Run = Cell & { configuration: SavedSimulationConfiguration; fights: Fight[] };
type Trace = Cell & {
  seed: number;
  selection: "first-seed" | "first-opening-control-denial";
  configuration: SavedSimulationConfiguration;
  events: { event: CombatLog["events"][number]; description: string }[];
};

const metrics = {
  survivalRate: (fight: Fight) => Number(fight.survived),
  decisiveWinRate: (fight: Fight) => Number(fight.decisiveWin),
  finalHp: (fight: Fight) => fight.finalHp,
  opponentFinalHp: (fight: Fight) => fight.opponentFinalHp,
  rounds: (fight: Fight) => fight.rounds,
  lostTurns: (fight: Fight) => fight.lostTurns,
  reactions: (fight: Fight) => fight.reactionCount,
  spentOnOpening: (fight: Fight) => fight.spentOnOpening,
  spentOnWeapon: (fight: Fight) => fight.spentOnWeapon,
  heldOnOpening: (fight: Fight) => fight.heldOnOpening,
  heldOnWeapon: (fight: Fight) => fight.heldOnWeapon,
  deniedWeaponReactions: (fight: Fight) => fight.deniedWeaponReactions,
  openingControlRounds: (fight: Fight) => fight.openingControlRounds,
  roundsWithOpening: (fight: Fight) => fight.roundsWithOpening,
  roundsWithWeapon: (fight: Fight) => fight.roundsWithWeapon,
  roundsWithBothThreats: (fight: Fight) => fight.roundsWithBothThreats,
};

function combineCounts(counts: Record<string, number>[]): Record<string, number>
{
  const sum: Record<string, number> = {};
  for (const group of counts)
    for (const [label, count] of Object.entries(group))
      sum[label] = (sum[label] ?? 0) + count;
  return sum;
}

function summarize(policy: PolicyName, runs: Run[], baseline: Run[])
{
  const fights = runs.flatMap(run => run.fights);
  const reference = baseline.flatMap(run => run.fights);
  assert.equal(reference.length, fights.length);
  assert.deepEqual(baseline.map(run => [run.seat, run.initiative]), runs.map(run => [run.seat, run.initiative]));
  assert.deepEqual(reference.map(fight => fight.seed), fights.map(fight => fight.seed));
  const n = fights.length;
  assert.ok(n > 0);
  const totals = {
    outcomes: combineCounts(fights.map(fight =>
      ({ [fight.outcome + "/" + (fight.winnerId ?? "tie")]: 1 }))),
    actionCosts: combineCounts(fights.map(fight => fight.actionCosts)),
    actions: combineCounts(fights.map(fight => fight.actions)),
    stances: combineCounts(fights.map(fight => fight.stances)),
    reactions: combineCounts(fights.map(fight => fight.reactions)),
  };
  const means = Object.fromEntries(Object.entries(metrics).map(([name, value]) => [
    name, fights.reduce((sum, fight) => sum + value(fight), 0) / n,
  ]));
  const pairedDeltaVsBalanced = Object.fromEntries(Object.entries(metrics).map(([name, value]) => [
    name, fights.reduce((sum, fight, index) => sum + value(fight) - value(reference[index]!), 0) / n,
  ]));
  return { policy, n, totals, means, pairedDeltaVsBalanced };
}

function traceFor(run: Run, log: CombatLog, selection: Trace["selection"]): Trace
{
  const { scenario, policy, seat, initiative, configuration } = run;
  const nameOf = (id: string) => [configuration.a, configuration.b].find(snapshot => snapshot.id === id)?.name ?? id;
  return {
    scenario, policy, seat, initiative, configuration, seed: log.seed, selection,
    events: log.events.map(event => ({ event, description: describeEvent(event, nameOf) })),
  };
}

function runCells(scenario: Scenario, policy: PolicyName, initiative: Initiative, traces: Trace[], immediateGuard = false): [Run, Run]
{
  const cell = (seat: Seat): Run =>
  {
    const configuration = configurationFor(scenario, policy, seat, initiative);
    if (immediateGuard)
    {
      const focal = seat === "A" ? configuration.policyA : configuration.policyB;
      assert.ok(focal?.sequence && focal.sequence.length === 2);
      focal.sequence = focal.sequence.slice(1);
    }
    return { scenario, policy, seat, initiative, configuration, fights: [] };
  };
  const a = cell("A");
  const b = cell("B");

  for (let seed = seedStart; seed < seedStart + seedCount; seed++)
  {
    const logs = [a, b].map(run =>
    {
      const log = reproduceFight(run.configuration, seed);
      const restored: SavedSimulationConfiguration = JSON.parse(JSON.stringify(run.configuration));
      assert.deepEqual(reproduceFight(restored, seed), log, "Serialized configuration must reproduce every event");
      const fight = readFight(log, run.configuration, initiative);
      run.fights.push(fight);
      if (seed === seedStart) traces.push(traceFor(run, log, "first-seed"));
      if (scenario !== "multiround" && fight.deniedWeaponReactions &&
        !traces.some(trace => trace.scenario === scenario && trace.selection === "first-opening-control-denial"))
        traces.push(traceFor(run, log, "first-opening-control-denial"));
      return log;
    });
    assert.deepEqual(normalizeSeating(logs[0]!), normalizeSeating(logs[1]!),
      [scenario, policy, initiative, seed, "Seat swap changed a non-seating event"].join(" / "));
  }
  return [a, b];
}

/** Keep the available responses and the chosen protection fixed. Only its timing changes. */
function timingContrast(runs: Run[])
{
  return runs.filter(run => run.policy === "scripted" && run.scenario !== "multiround" && run.seat === "A")
    .map(delayed =>
    {
      const pair = { scenario: delayed.scenario, initiative: delayed.initiative };
      const [early] = runCells(pair.scenario, "scripted", pair.initiative, [], true);
      const n = early.fights.length;
      assert.equal(n, delayed.fights.length);
      const comparisons = early.fights.map((first, index) =>
      {
        const second = delayed.fights[index]!;
        assert.equal(first.seed, second.seed);
        assert.equal(first.spentOnOpening, 1);
        assert.equal(second.heldOnOpening, 1);
        return {
          seed: first.seed, now: first.finalHp, later: second.finalHp,
          survivalChange: Number(second.survived) - Number(first.survived),
          denied: second.deniedWeaponReactions > 0,
        };
      });
      const mean = (pick: (c: typeof comparisons[number]) => number) =>
        comparisons.reduce((sum, c) => sum + pick(c), 0) / n;
      return {
        ...pair, n,
        immediateSurvival: mean(c => Number(c.now > 0)), delayedSurvival: mean(c => Number(c.later > 0)),
        survivalChange: mean(c => c.survivalChange), hpChange: mean(c => c.later - c.now),
        livesGained: comparisons.filter(c => c.survivalChange > 0).length,
        livesLost: comparisons.filter(c => c.survivalChange < 0).length,
        denied: comparisons.filter(c => c.denied).length,
        comparisons,
      };
    });
}

function assertCoverage(scenario: Scenario, runs: Run[]): void
{
  const fights = runs.flatMap(run => run.fights);
  if (scenario === "multiround")
  {
    const actionCounts = combineCounts(fights.map(fight => fight.actions));
    const proactive = Object.keys(actionCounts).filter(action => action !== "weapon");
    assert.ok(proactive.length >= 2, "Expected distinct proactive choices in the multi-round scenario");
    return;
  }
  assert.ok(fights.some(fight => fight.roundsWithBothThreats > 0), scenario + " must resolve both threats");
  assert.ok(fights.some(fight => fight.deniedWeaponReactions > 0), scenario + " must deny a weapon reaction");
  assert.ok(fights.some(fight => fight.spentOnOpening > 0), scenario + " must spend on the opening");
  assert.ok(fights.some(fight => fight.heldOnOpening > 0), scenario + " must hold on the opening");
}

function writeJson(dir: string, name: string, payload: unknown): void
{
  writeFileSync(join(dir, name), JSON.stringify(payload, null, 2) + "\n", { flag: "wx" });
}

export function collectStudy(dir: string)
{
  assert.ok(!existsSync(dir), "Specify a new output directory");
  const traces: Trace[] = [];
  const allRuns = scenarios.flatMap(scenario => policyNames.flatMap(policy =>
    initiativeOrders.flatMap(initiative => runCells(scenario, policy, initiative, traces))));

  const summary = {
    design: { rulesVersion: COMBAT_RULES_VERSION, nodeVersion: process.version, focalId,
      seedStart, seedCount, policyNames, seats, initiativeOrders, thresholds, referencePolicy: "balanced" },
    checks: {
      replays: allRuns.length * seedCount,
      seatSwaps: allRuns.length * seedCount / seats.length,
      fixedInitiative: true,
      singleReactionPerRound: true,
      scenarioCoverage: true,
    },
    scenarios: scenarios.map(scenario =>
    {
      const runs = allRuns.filter(run => run.scenario === scenario);
      const baseline = runs.filter(run => run.policy === "balanced");
      assertCoverage(scenario, runs);
      return {
        scenario,
        pooled: policyNames.map(policy => summarize(policy, runs.filter(run => run.policy === policy), baseline)),
        cells: runs.map(run => ({
          seat: run.seat, initiative: run.initiative,
          ...summarize(run.policy, [run], baseline.filter(r => r.seat === run.seat && r.initiative === run.initiative)),
        })),
      };
    }),
  };
  const timing = timingContrast(allRuns);
  mkdirSync(dir);
  writeJson(dir, "timing.json", timing);
  writeJson(dir, "summary.json", summary);
  writeJson(dir, "runs.json", allRuns);
  writeJson(dir, "traces.json", traces);
  return { dir, runs: allRuns.length, fights: summary.checks.replays, traces: traces.length };
}
