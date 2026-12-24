import { isDeepStrictEqual } from "node:util";
import { DUEL_20_RULES_VERSION, DUEL_17_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { isProfileRule } from "@/domain/combat-lab/engine/profileRules";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { WarriorProfile } from "./profiles";

export const settings = { policyA: { name: "balanced" }, policyB: { name: "balanced" }, seedStart: 190001, count: 32,
  distanceST: 5, maxRounds: 8, longer: 16 };

/** A and B are the ordered seats. Lowercase indicates a lead at the cap, not elimination. */
function matchup(a: CombatantSnapshot, b: CombatantSnapshot, rulesVersion: string, maxRounds: number, trace = false)
{
  const { policyA, policyB, seedStart, count, distanceST } = settings;
  const config = { policyA, policyB, seedStart, count, distanceST, maxRounds, a, b, rulesVersion };
  let outcomes = "";
  const rounds: number[] = [];
  const uses = new Map<string, number>();
  for (let k = 0; k < config.count; k++)
  {
    const seed = config.seedStart + k;
    const log = reproduceFight(config, seed);
    if (!k && !isDeepStrictEqual(log, reproduceFight(config, seed))) throw new Error("Unstable matrix replay.");
    if (trace)
      for (const e of log.events)
        if ((e.kind === "maneuver" || e.kind === "reaction") && e.actorId === a.id)
          uses.set(e.maneuverId, (uses.get(e.maneuverId) ?? 0) + 1);
    const end = log.events.at(-1);
    if (end?.kind !== "combatEnd" || log.seed !== seed || ![null, a.id, b.id].includes(end.winnerId) ||
      end.rounds < 1 || end.rounds > maxRounds) throw new Error("Invalid matrix outcome.");
    const winner = end.winnerId === a.id ? "A" : end.winnerId === b.id ? "B" : "=";
    outcomes += end.reason === "knockout" || end.reason === "lethal" ? winner : winner.toLowerCase();
    rounds.push(end.rounds);
  }
  return { outcomes, rounds, uses: Object.fromEntries(uses) };
}

export function measureMatrix(previous: WarriorProfile[], current: WarriorProfile[])
{
  const selected = current.map(({ snapshot }) => ({
    ...snapshot, maneuvers: snapshot.maneuvers.filter(m => !isProfileRule(m.warrior)),
  }));
  return current.flatMap((x, i) => current.flatMap((y, j) => i === j ? [] : [{
    a: x.position, b: y.position,
    original: matchup(previous[i].snapshot, previous[j].snapshot, DUEL_17_RULES_VERSION, settings.maxRounds),
    selected: matchup(selected[i], selected[j], DUEL_20_RULES_VERSION, settings.maxRounds),
    current: matchup(x.snapshot, y.snapshot, DUEL_20_RULES_VERSION, settings.maxRounds, true),
    longer: matchup(x.snapshot, y.snapshot, DUEL_20_RULES_VERSION, settings.longer),
  }]));
}
