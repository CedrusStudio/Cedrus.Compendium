import { isDeepStrictEqual } from "node:util";
import { loadBalanceProfiles } from "../warrior-balance/profiles";
import { COMBAT_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { runStudy } from "@/domain/combat-lab/analysis/designer/study";
import { exportStudy, replayStudy } from "@/domain/combat-lab/analysis/designer/receipt";
import { maneuverOmission } from "@/domain/combat-lab/engine/ruleCoverage";
import { DISTANCE_ST } from "@/domain/combat-lab/engine/resolveRangedAttack";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";

const settings = {
  rulesVersion: COMBAT_RULES_VERSION, policyA: { name: "balanced" }, policyB: { name: "balanced" },
  count: 4, maxRounds: 8, distanceST: DISTANCE_ST.normalny, seedStart: 61001,
};

function outcome(a: CombatantSnapshot, b: CombatantSnapshot, seed: number, repeat: boolean)
{
  const config = { ...settings, a, b };
  const fight = reproduceFight(config, seed);
  if (repeat && !isDeepStrictEqual(fight, reproduceFight(config, seed))) throw new Error("Non-repeatable warrior duel.");
  const end = fight.events.at(-1);
  if (end?.kind !== "combatEnd" || ![null, a.id, b.id].includes(end.winnerId) ||
    !Number.isInteger(end.rounds) || end.rounds < 1 || end.rounds > settings.maxRounds) throw new Error("Invalid fight end.");
  return { winner: end.winnerId === a.id ? "A" : end.winnerId === b.id ? "B" : "draw", reason: end.reason, rounds: end.rounds };
}

function studyCheck(subject: CombatantSnapshot, opponent: CombatantSnapshot)
{
  const study = runStudy({
    source: "roster", subject, opponent, change: { kind: "damage", delta: 2 },
    maxRounds: 8, count: 10, seedStart: 63001, policyA: settings.policyA.name, policyB: settings.policyB.name,
  });
  const first = exportStudy({ study, note: "Próba odtworzenia porównania na kopii." });
  const second = exportStudy(replayStudy(first));
  if (!isDeepStrictEqual(JSON.parse(first), JSON.parse(second))) throw new Error("Designer replay changed.");
}

/** Coverage probe. Export order fixes the comparison partner and each ordered pair plays both seats. */
export function checkWarriors(
  previous: string, directory: string, hashes: Record<string, string>,
  expectedUnresolved: ReadonlyMap<string, number> = new Map(),
)
{
  const prior = loadBalanceProfiles(previous);
  const profiles = loadBalanceProfiles(directory, hashes);
  if (!profiles.length || profiles.length !== prior.length || new Set(profiles.map(p => p.snapshot.id)).size !== profiles.length)
    throw new Error("Warrior cohort changed.");
  let studies = 0;
  let unarmedStudies = 0;
  const cards = profiles.map(({ position, snapshot, flags, unresolved, missingReverse, unarmed, audit }, i) => {
    const opponent = profiles[(i + 1) % profiles.length]!.snapshot;
    if (snapshot.id !== prior[i]!.snapshot.id || unresolved !== (expectedUnresolved.get(snapshot.id) ?? 0) || missingReverse)
      throw new Error("Card identity or link drift.");
    const earlier = prior[i]!.snapshot;
    const available = (s: CombatantSnapshot) => s.maneuvers.filter(m => !maneuverOmission(m, s)).map(m => m.id);
    const oldIds = new Set(available(earlier));
    const newIds = new Set(available(snapshot));
    const gains = snapshot.maneuvers.filter(m => newIds.has(m.id) && !oldIds.has(m.id)).map(m => m.name + " " + m.grade);
    const losses = earlier.maneuvers.filter(m => oldIds.has(m.id) && !newIds.has(m.id)).map(m => m.name + " " + m.grade);
    studyCheck(snapshot, opponent);
    studies++;
    if (unarmed) { studyCheck(unarmed, opponent); unarmedStudies++; }
    return { position, name: snapshot.name, flags, audit, unresolved, missingReverse,
      available: newIds.size, gains, losses, variants: unarmed ? 2 : 1 };
  });
  const changes = [];
  let cases = 0, limits = 0, winners = 0;
  for (const [i, a] of profiles.entries()) for (const [j, b] of profiles.entries())
  {
    if (i === j) continue;
    for (let k = 0; k < settings.count; k++)
    {
      const seed = settings.seedStart + k;
      const before = outcome(prior[i]!.snapshot, prior[j]!.snapshot, seed, false);
      const after = outcome(a.snapshot, b.snapshot, seed, true);
      if (before.winner !== after.winner) winners++;
      if (after.reason === "timeout" || after.reason === "draw") limits++;
      if (!isDeepStrictEqual(before, after)) changes.push({ a: a.position, b: b.position, seed, before, after });
      cases++;
    }
  }
  return { settings, cards, changes, summary: { warriors: profiles.length, studies, unarmedStudies, cases,
    limits, winners, outcomeChanges: changes.length, cardsWithGains: cards.filter(c => c.gains.length).length,
    cardsWithLosses: cards.filter(c => c.losses.length).length } };
}
