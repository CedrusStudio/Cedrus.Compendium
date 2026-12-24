/**
 * Reproduce the M1 migration review on two local exports. No database or
 * output-file access. Keep the historical 77 batches out of the runtime.
 */
import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { buildSnapshotFromSelection, createSelection } from "@/application/combat-lab/builder/combatantSelection";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { restoredRanks } from "@/domain/combat-lab/engine/restoredManeuvers";
import { duelManeuver, maneuverOmission } from "@/domain/combat-lab/engine/ruleCoverage";
import { COMBAT_RULES_VERSION, DUEL_19_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import { createHash } from "node:crypto";
import { inspect } from "./rehearse";
import { loadDuelCards } from "../warrior-balance/profiles";
import { readCatalogManeuver, reviewCatalogManeuver } from "./maneuvers";
import { reviewWithdrawal } from "./withdrawals";

function inventory(directory: string)
{
  const { hashes, data } = inspect(directory);
  const digest = createHash("sha256").update(JSON.stringify(Object.keys(hashes).sort().map(key => [key, hashes[key]]))).digest("hex");
  const maneuvers = new Map<string, Record<string, unknown>>();
  for (const row of data.get("Maneuver") ?? [])
  {
    assert(typeof row.id === "string" && row.id && !maneuvers.has(row.id));
    maneuvers.set(row.id, row);
  }
  assert.equal(maneuvers.size, 993);
  return { maneuvers, hashes, directory, digest };
}

type Inventory = ReturnType<typeof inventory>;
type Replacement = { description: string; effects: []; simulatable: undefined; unsupportedReason: undefined };

function qualify(original: Inventory, prior: Inventory)
{
  const restored = new Map<string, Replacement>();
  const manual = new Set<string>();
  for (const [id, source] of original.maneuvers)
  {
    const row = prior.maneuvers.get(id);
    assert(row && row.grade === source.grade && row.name === source.name);
    if (source.simulatable !== true || row.simulatable !== false) continue;
    const first = { ...source, ...reviewCatalogManeuver(source).patch };
    const second = reviewWithdrawal(source, first);
    assert.equal(reviewSnapshot(row).hash, reviewSnapshot({ ...first, ...second.patch }).hash);
    const current = duelManeuver(readCatalogManeuver(source).definition);
    const rank = restoredRanks.find(r => r.rule === current.warrior);
    if (rank)
      restored.set(id, { description: rank.proposal, effects: [], simulatable: undefined, unsupportedReason: undefined });
    else
    {
      assert.equal(current.simulatable, false);
      manual.add(id);
    }
  }
  assert.equal(restored.size, 4);
  assert.equal(manual.size, 41);
  return { restored, manual };
}

const opponents = ["Dualista", "Pięściarz", "Szachraj", "Mumia", "Konny Rycerz Białej Iglicy"];

function cards(source: Inventory, replacements?: Map<string, Replacement>)
{
  const result = new Map<string, CombatantSnapshot>();
  for (const card of loadDuelCards(source.directory, source.hashes, "all"))
  {
    const selection = createSelection(card.id, card.name);
    if (card.name === "Pięściarz" || card.name === "Szachraj")
      selection.unarmedOffenseId = selection.offenseId = card.offenses[0].id;
    const maneuvers = card.maneuvers.map(m => ({ ...m, ...replacements?.get(m.id) }));
    result.set(card.id, buildSnapshotFromSelection({ ...card, maneuvers }, selection));
  }
  assert.equal(result.size, 218);
  return result;
}

function counters()
{
  return { cards: 0, pairs: 0, previousUses: 0, uses: 0, previousWins: 0, wins: 0, winnerChanges: 0, durationChanges: 0,
    previewUses: 0, previewWins: 0, previewWinnerChanges: 0 };
}

function compare(source: Inventory, prior: Inventory)
{
  assert.equal(COMBAT_RULES_VERSION, "duel-20");
  // Bind both exports, including unrelated card, defense and learning context.
  assert.equal(source.digest, "56bc837b9d2fcaffa46316242ce158097c556286a9401cb3a2636bdf90178855");
  assert.equal(prior.digest, "640828c0f4024e9f6f17228e8ca2d592522c13f449c2d5f6872dbf826e514f00");
  const { restored, manual } = qualify(source, prior);
  const current = cards(source);
  const preview = cards(prior, restored);
  const rivals = [...current.values()].filter(s => opponents.includes(s.name));
  assert.deepEqual(rivals.map(r => r.name).sort(), [...opponents].sort());
  const rows: Record<string, ReturnType<typeof counters>> = {};
  let retained = 0, historicalOmissions = 0, affected = 0;

  for (const [id, subject] of current)
  {
    const candidate = preview.get(id);
    assert(candidate);
    if (subject.maneuvers.some(m => restored.has(m.id) || manual.has(m.id))) affected++;
    for (const m of subject.maneuvers)
    {
      const after: CombatantSnapshot["maneuvers"][number] | undefined = candidate.maneuvers.find(move => move.id === m.id);
      if (!maneuverOmission(m, subject)) assert(after && !maneuverOmission(after, candidate));
      if (manual.has(m.id))
      {
        assert(after && maneuverOmission(m, subject) && maneuverOmission(after, candidate));
        historicalOmissions++;
      }
      if (!restored.has(m.id)) continue;
      assert.deepEqual(after, m);
      retained++;
      const legacy = readCatalogManeuver(source.maneuvers.get(m.id)!).definition;
      const previous = { ...subject, maneuvers: subject.maneuvers.map(move => move.id === m.id ? legacy : move) };

      for (const essence of m.warrior === "devilAegis" ? [0, 10] : [undefined])
      {
        const stats = rows[m.warrior + (essence === undefined ? "" : "-" + essence)] ??= counters();
        stats.cards++;
        for (const rival of rivals) for (const reversed of [false, true]) for (let seed = 0; seed < 128; seed++)
        {
          function run(profile: CombatantSnapshot, rulesVersion: string, opponent = rival)
          {
            const actor = essence === undefined ? profile : { ...profile, startingResources: { essence } };
            const config = {
              rulesVersion, a: reversed ? opponent : actor, b: reversed ? actor : opponent,
              count: 128, seedStart: 0, maxRounds: 100, policyA: { name: "value" }, policyB: { name: "value" },
            };
            const { events } = reproduceFight(config, seed);
            if (!seed) assert.deepEqual(reproduceFight(JSON.parse(JSON.stringify(config)), seed).events, events);
            const end = events.at(-1);
            assert(end?.kind === "combatEnd");
            const uses = events.filter(e => (e.kind === "maneuver" || e.kind === "reaction") &&
              e.actorId === id && e.maneuverId === m.id);
            if (rulesVersion === COMBAT_RULES_VERSION && essence !== undefined)
              assert(uses.length <= essence / 10 && uses.every(e => e.kind === "reaction" &&
                e.devilAegis?.costEssence === 10 && e.devilAegis.remainingEssence === 0));
            return { winner: end.winnerId, rounds: end.rounds, used: uses.length > 0 };
          }
          const old = run(previous, DUEL_19_RULES_VERSION);
          const fresh = run(subject, COMBAT_RULES_VERSION);
          const proposed = run(candidate, COMBAT_RULES_VERSION, preview.get(rival.id)!);
          stats.pairs++;
          if (old.used) stats.previousUses++;
          if (fresh.used) stats.uses++;
          if (proposed.used) stats.previewUses++;
          if (old.winner === id) stats.previousWins++;
          if (fresh.winner === id) stats.wins++;
          if (proposed.winner === id) stats.previewWins++;
          if (old.winner !== fresh.winner) stats.winnerChanges++;
          if (old.rounds !== fresh.rounds) stats.durationChanges++;
          if (fresh.winner !== proposed.winner) stats.previewWinnerChanges++;
        }
      }
    }
  }
  assert.deepEqual([affected, retained, historicalOmissions], [41, 7, 42]);
  assert.deepEqual(Object.keys(rows).sort(), ["devilAegis-0", "devilAegis-10", "snakeMove", "vampireBarrier", "wingSpread"]);
  return {
    originalSha256: source.digest, rehearsalSha256: prior.digest, rules: COMBAT_RULES_VERSION,
    cards: current.size, affected, retained, historicalOmissions, manualRanks: manual.size, rows,
  };
}

try
{
  const { values } = parseArgs({ options: { original: { type: "string" }, rehearsal: { type: "string" } } });
  assert(values.original && values.rehearsal);
  console.log(JSON.stringify(compare(inventory(values.original), inventory(values.rehearsal)), null, 2));
}
catch
{
  // Assertion and parser errors can contain private source fields.
  console.error("M1 review failed. Check --original and --rehearsal against the December 23 exports and the M1 revision.");
  process.exitCode = 1;
}
