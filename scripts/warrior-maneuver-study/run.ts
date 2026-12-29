import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { maneuverOmission, ruleNotes } from "@/domain/combat-lab/engine/ruleCoverage";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { config, divergence, outcomes, policyNames, run, sides, useEvidence } from "./measure";
import { loadProfiles } from "./profiles";

const [ledgerRoot, destination, panel, countArg = "100", seedArg = "130001",
  cardFilter, maneuverFilter, opponentFilter, ...extra] = process.argv.slice(2);
assert(ledgerRoot && destination && (panel === "baseline" || panel === "candidate"),
  "Usage: run.ts <post-M10 ledger root> <output directory> baseline|candidate [count=100] [seedStart=130001] [card] [maneuver] [opponent]");
assert.equal(extra.length, 0, "Unexpected arguments after the optional card, maneuver and opponent names.");
const count = Number(countArg);
const seedStart = Number(seedArg);
assert(Number.isSafeInteger(count) && count >= 2 && count <= 1000 && Number.isSafeInteger(seedStart) &&
  seedStart >= 1 && seedStart + count - 1 <= 2_147_483_647, "Expected 2–1000 seeds in the supported positive integer range.");

const pairsPath = join(destination, "paired-runs.json");
const summaryPath = join(destination, "summary.json");
assert(!existsSync(pairsPath) && !existsSync(summaryPath), "Choose a fresh output directory to preserve previous reports.");
const catalog = loadProfiles(ledgerRoot);
const matches = (selection: string | undefined, name: string) => !selection || selection === "*" || selection === name;
const assignments = catalog[panel].filter(({ profile, maneuver }) => matches(cardFilter, profile.name) && matches(maneuverFilter, maneuver.name));
const opponents = catalog.opponents.filter(({ name }) => matches(opponentFilter, name));
assert(assignments.length > 0 && opponents.length > 0, "No matching study assignments or opponents.");
const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);
const mean = (numbers: number[]) => sum(numbers) / numbers.length;
const digest = (log: CombatLog) => createHash("sha256").update(JSON.stringify(log)).digest("hex");

function counts(keys: string[])
{
  const result: Record<string, number> = {};
  for (const key of keys) result[key] = (result[key] ?? 0) + 1;
  return result;
}

function totals(records: Record<string, number>[])
{
  const result: Record<string, number> = {};
  for (const row of records) for (const [key, value] of Object.entries(row)) result[key] = (result[key] ?? 0) + value;
  return result;
}

// Wilson score intervals for improvement and reversal counts, with a Bonferroni
// adjustment for the two components of a single paired 95% score interval.
function pairedScore(differences: number[])
{
  const n = differences.length;
  function wilson(k: number)
  {
    const z = 2.2414027;
    const p = k / n;
    const divisor = 1 + z * z / n;
    const center = (p + z * z / (2 * n)) / divisor;
    const width = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / divisor;
    return [Math.max(0, center - width), Math.min(1, center + width)] as const;
  }
  const gains = differences.filter(delta => delta === 1).length;
  const losses = differences.filter(delta => delta === -1).length;
  const gain = wilson(gains);
  const loss = wilson(losses);
  return { delta: (gains - losses) / n, gains, losses, unchanged: n - gains - losses,
    score95: [gain[0] - loss[1], gain[1] - loss[0]] };
}

function savedWitness(configuration: SavedSimulationConfiguration, seed: number, log: CombatLog)
{
  const frozen = { ...configuration, count: 1, seedStart: seed };
  const serialized = JSON.parse(JSON.stringify(frozen)) as SavedSimulationConfiguration;
  const restored = reproduceFight(serialized, seed);
  const logSha256 = digest(log);
  assert.equal(digest(restored), logSha256, `Saved replay differs for seed ${seed}.`);
  return { configuration: serialized, logSha256 };
}

function evaluate(
  focal: typeof assignments[number], opponent: typeof catalog.opponents[number],
  side: typeof sides[number], policy: typeof policyNames[number],
)
{
  const { profile, maneuver } = focal;
  const variant = structuredClone(profile.snapshot);
  const baseline = structuredClone(variant);
  const control = baseline.maneuvers.filter(item => item.id === maneuver.id);
  assert.equal(control.length, 1, "The compared profile must carry one copy of the tested rank.");
  const omitted = maneuverOmission(maneuver, variant, opponent.snapshot) ?? null;
  const followUp = maneuver.warrior === "cunningTurn"
    ? variant.maneuvers.find(({ warrior }) => warrior === "killingArt")?.name
      ?? variant.maneuvers.find(({ warrior }) => warrior === "bleedingStrike")?.name
    : undefined;
  if (policy === "scripted" && followUp)
  {
    // A missing name advances the script even during a reaction. Keep the disabled
    // opening in its own phase so the follow-up waits for the next own turn.
    const [opening] = control;
    assert(opening && opening.castTime === "Standardowa" && !opening.effects.length);
    delete opening.warrior;
    opening.simulatable = false;
    opening.unsupportedReason = "Wyłączono na potrzeby porównania sekwencji.";
  }
  else baseline.maneuvers = baseline.maneuvers.filter(item => item.id !== maneuver.id);
  const before = config(baseline, opponent.snapshot, maneuver, side, policy, count, seedStart, followUp);
  const after = config(variant, opponent.snapshot, maneuver, side, policy, count, seedStart, followUp);
  let divergenceWitness: ReturnType<typeof witness> | undefined;
  let effectWitness: ReturnType<typeof witness> | undefined;
  let limitedWitness: ReturnType<typeof witness> | undefined;

  function witness(seed: number, original: CombatLog, changed: CombatLog, delta: ReturnType<typeof divergence>,
    observations: ReturnType<typeof useEvidence>["observations"])
  {
    const originalIndex = delta?.mechanics ? delta.mechanics.baselineIndex : delta?.first.index;
    const changedIndex = delta?.mechanics ? delta.mechanics.variantIndex : delta?.first.index;
    return { seed, baseline: savedWitness(before, seed, original), variant: savedWitness(after, seed, changed),
      delta, originalEvent: originalIndex == null ? null : original.events[originalIndex] ?? null,
      changedEvent: changedIndex == null ? null : changed.events[changedIndex] ?? null,
      evidence: observations.map(observation => ({ ...observation, event: changed.events[observation.eventIndex] })),
    };
  }

  const records = Array.from({ length: count }, (_, index) => {
    const seed = seedStart + index;
    const left = run(before, seed, side, maneuver.id);
    const right = run(after, seed, side, maneuver.id);
    assert.equal(Object.keys(left.offers).length, 0, "Omitted maneuver was available.");
    if (policy === "scripted" && followUp)
    {
      for (const { log } of [left, right])
      {
        const firstTurn = log.events.findIndex(event => event.kind === "turnEnd" && event.actorId === variant.id);
        const early = log.events.slice(0, firstTurn < 0 ? undefined : firstTurn);
        assert(!early.some(event => event.kind === "maneuver" && event.actorId === variant.id &&
          event.maneuverName === followUp), "Scripted follow-up was used on the opening turn.");
      }
    }
    const origin = outcomes(left.log, before, side);
    const change = outcomes(right.log, after, side);
    const delta = divergence(left.log, right.log);
    const { observations, ...usage } = useEvidence(right.log, after, side, maneuver);
    if (delta && !divergenceWitness) divergenceWitness = witness(seed, left.log, right.log, delta, observations);
    if (usage.effectEvents > 0 && !effectWitness) effectWitness = witness(seed, left.log, right.log, delta, observations);
    if (usage.declarations > 0 && usage.effectEvents === 0 && !limitedWitness)
      limitedWitness = witness(seed, left.log, right.log, delta, observations);
    return { seed, baseline: origin, variant: change, divergence: delta, offers: right.offers, picks: right.picks, usage };
  });
  const wins = records.map(record => Number(record.variant.outcome === "eliminationWin") - Number(record.baseline.outcome === "eliminationWin"));
  const win = pairedScore(wins);
  const outcome = (key: "baseline" | "variant") => counts(records.map(record => record[key].outcome));
  const rounds = (key: "baseline" | "variant") => counts(records.map(record => String(record[key].rounds)));
  const difference = (value: (result: typeof records[number]["variant"]) => number) =>
    mean(records.map(({ baseline, variant }) => value(variant) - value(baseline)));

  return { label: profile.name, opponent: opponent.name, maneuver: { id: maneuver.id, name: maneuver.name, rank: maneuver.grade },
    side, policy, omission: omitted,
    notes: { focal: ruleNotes(variant, opponent.snapshot), opponent: ruleNotes(opponent.snapshot, variant) },
    stats: { eliminationWin: win, outcome: { baseline: outcome("baseline"), variant: outcome("variant") },
      rounds: { baseline: rounds("baseline"), variant: rounds("variant"), meanDelta: difference(result => result.rounds) },
      turnsDelta: { focal: difference(result => result.turns.focal), opponent: difference(result => result.turns.opponent) },
      lostTurnsDelta: { focal: difference(result => result.lostTurns.focal), opponent: difference(result => result.lostTurns.opponent) },
      remainingHpDelta: { focal: difference(result => result.hp.focal), opponent: difference(result => result.hp.opponent) },
      hpLostDelta: { focal: difference(result => result.hpLost.focal), opponent: difference(result => result.hpLost.opponent) },
      offers: totals(records.map(record => record.offers)), picks: totals(records.map(record => record.picks)),
      declared: sum(records.map(record => record.usage.declarations)), tests: sum(records.map(record => record.usage.tests)),
      wins: sum(records.map(record => record.usage.wins)), ties: sum(records.map(record => record.usage.ties)),
      effectEvents: sum(records.map(record => record.usage.effectEvents)),
      associatedWounds: sum(records.map(record => record.usage.associatedWounds)),
      associatedHpLost: sum(records.map(record => record.usage.associatedHpLost)),
      criticalHits: sum(records.map(record => record.usage.criticalHits)),
      receipts: totals(records.map(record => record.usage.receipts)),
      fightsWithOffer: records.filter(record => Object.keys(record.offers).length > 0).length,
      fightsWithDeclaration: records.filter(record => record.usage.declarations > 0).length,
      fightsWithEffect: records.filter(record => record.usage.effectEvents > 0).length,
      firstDivergences: counts(records.map(record => record.divergence?.first.variantKind ?? "none")),
      firstMechanicalDivergences: counts(records.map(record => record.divergence?.mechanics?.variantKind ?? "none")),
      differencesWithoutDeclaration: records.filter(record => record.usage.declarations === 0 && record.divergence?.mechanics).length,
      evidence: totals(records.map(record => record.usage.details)),
      profileChecks: { baseline: totals(records.map(record => record.baseline.exchanges)), variant: totals(records.map(record => record.variant.exchanges)) },
    },
    records, configuration: { baseline: before, variant: after },
    witnesses: { firstDivergence: divergenceWitness ?? null, firstEffect: effectWitness ?? null, firstLimited: limitedWitness ?? null },
  };
}

const matched = assignments.flatMap(assignment => opponents.flatMap(opponent =>
  policyNames.map(policy => {
    const [a, b] = sides.map(side => evaluate(assignment, opponent, side, policy));
    assert(a && b);
    const aDelta = a.stats.eliminationWin.delta;
    const bDelta = b.stats.eliminationWin.delta;
    return { slots: { A: a, B: b }, sideDelta: bDelta - aDelta, oppositeSigns: aDelta * bDelta < 0 };
  })));
const cells = matched.flatMap(({ slots }) => [slots.A, slots.B]);
const acceptance = assignments.map(({ profile, maneuver }) => {
  const scoped = cells.filter(cell => cell.label === profile.name && cell.maneuver.id === maneuver.id);
  const matching = scoped.find(cell => cell.stats.fightsWithEffect > 0);
  const possible = scoped.some(cell => cell.stats.fightsWithOffer > 0);
  const declared = scoped.some(cell => cell.stats.fightsWithDeclaration > 0);
  const reasons = [...new Set(scoped.flatMap(cell => cell.omission ? [cell.omission] : []))];
  const status = matching ? "effect witnessed" : declared ? "declared without confirmed effect" :
    possible ? "offered without declaration" : scoped.every(cell => cell.omission) ? "omitted by rule" : "no eligible window observed";
  return { card: profile.name, maneuver: maneuver.name, rank: maneuver.grade, status, reasons,
    witness: matching && { opponent: matching.opponent, side: matching.side, policy: matching.policy,
      seed: matching.witnesses.firstEffect?.seed } };
});

const metadata = { panel, rulesVersion: COMBAT_RULES_VERSION, node: process.version,
  count, seedStart, maxRounds: 20, assignments: assignments.length, comparisons: cells.length, fights: cells.length * count * 2,
  selection: { card: cardFilter ?? "*", maneuver: maneuverFilter ?? "*", opponent: opponentFilter ?? "*" },
  inputs: catalog.inputs, twoWeaponCoverage: catalog.twoWeaponCoverage, acceptance };
mkdirSync(destination, { recursive: true });
writeFileSync(pairsPath, JSON.stringify(matched), { flag: "wx" });
writeFileSync(summaryPath, JSON.stringify({ ...metadata,
  profiles: catalog.profiles.map(({ name, selection, snapshot }) => ({ name, selection, notes: ruleNotes(snapshot) })),
  cases: matched.map(({ slots, ...comparison }) => ({ ...comparison, slots: Object.fromEntries(Object.entries(slots).map(([side, cell]) => {
    const { label, opponent, maneuver, policy, omission, notes, stats, witnesses } = cell;
    return [side, { label, opponent, maneuver, side, policy, omission, notes, stats,
      witnesses: { firstDivergence: witnesses.firstDivergence?.seed, firstEffect: witnesses.firstEffect?.seed,
        firstLimited: witnesses.firstLimited?.seed } }];
  })) })),
}, null, 2), { flag: "wx" });
console.log(JSON.stringify(metadata, null, 2));
