/**
 * Reduce a full `CombatLog` to a compact `RawResult` for statistical analysis.
 */

import type { CombatLog, CombatEvent } from "@/domain/combat-lab/engine/CombatLog";
import type { ManeuverUse, RawResult } from "@/domain/combat-lab/simulation/RawResult";
import { getEliminationCauses } from "@/domain/combat-lab/simulation/eliminationCauses";
import { addManeuverUse, isManeuverUse } from "@/domain/combat-lab/simulation/maneuverUses";

export function summarizeCombat(log: CombatLog): RawResult
{
  const end = log.events.find(e => e.kind === "combatEnd");
  const start = log.events.find(e => e.kind === "combatStart");
  const winnerId = end?.winnerId ?? null;
  const eliminationCauses = getEliminationCauses(log.events, start, end);

  const maneuverUsage = new Map<string, number>();
  const maneuverUses = new Map<string, ManeuverUse>();
  const spellUsage = new Map<string, number>();
  const sides = new Map(start?.combatants.map((combatant, index) => [combatant.id, index === 0 ? "A" : "B"] as const));

  for (const event of log.events)
  {
    if (isManeuverUse(event))
    {
      maneuverUsage.set(event.maneuverName, (maneuverUsage.get(event.maneuverName) ?? 0) + 1);
      const side = sides.get(event.actorId);
      if (side) addManeuverUse(maneuverUses, { name: event.maneuverName, side, kind: event.kind, count: 1 });
    }
    else if (event.kind === "spellCast")
    {
      spellUsage.set(event.spellName, (spellUsage.get(event.spellName) ?? 0) + 1);
    }
  }

  return {
    seed: log.seed,
    winnerId,
    reason: end?.reason ?? "draw",
    rounds: end?.rounds ?? 0,
    winnerRemainingHp: winnerId ? remainingHpFor(log.events, winnerId, start) : null,
    deathCause: winnerId ? eliminationCauses[0] ?? "none" : "none",
    eliminationCauses,
    maneuverUsage: Object.fromEntries(maneuverUsage),
    maneuverUses: [...maneuverUses.values()],
    spellUsage: Object.fromEntries(spellUsage),
    schemaVersion: 1,
  };
}

/** The last `remainingHp` recorded for a combatant, else its starting maxHp. */
function remainingHpFor(events: CombatEvent[], id: string, start: Extract<CombatEvent, { kind: "combatStart" }> | undefined): number
{
  for (let i = events.length - 1; i >= 0; i--)
  {
    const event = events[i]!;
    if ("remainingHp" in event && event.targetId === id) return event.remainingHp;
  }

  return start?.combatants.find(combatant => combatant.id === id)?.maxHp ?? 0;
}
