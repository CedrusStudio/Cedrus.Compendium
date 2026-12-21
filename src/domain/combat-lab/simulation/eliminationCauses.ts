import type { CombatEndReason, CombatEvent } from "@/domain/combat-lab/engine/CombatLog";
import type { DeathCause } from "@/domain/combat-lab/simulation/RawResult";

type CombatEnd = Extract<CombatEvent, { kind: "combatEnd" }> & {
  eliminations?: readonly { targetId: string; causeEventIndex?: number }[];
};

export function getEliminationCauses(
  events: CombatEvent[],
  end: CombatEnd | undefined,
): DeathCause[]
{
  if (!end || end.reason === "timeout") return [];
  if (!end.eliminations) return unattributedEliminationCauses(end.reason);

  return end.eliminations.map(({ targetId, causeEventIndex }) =>
  {
    if (causeEventIndex === undefined) return "none";
    const cause = events[causeEventIndex];
    return cause && "targetId" in cause && cause.targetId === targetId ? damageCause(cause) : "none";
  });
}

/** Older 1v1 results establish the elimination count but do not identify the decisive events. */
export function unattributedEliminationCauses(reason: CombatEndReason): DeathCause[]
{
  if (reason === "timeout") return [];
  return reason === "draw" ? ["none", "none"] : ["none"];
}

function damageCause(event: CombatEvent): DeathCause
{
  if (event.kind === "attack" && event.dealt > 0) return "weapon";
  if (event.kind === "rangedAttack" && event.hit && event.dealt > 0) return "weapon";
  if (event.kind === "spellCast" && event.hit && event.dealt > 0) return "ability";
  if (event.kind === "damage" && event.amount > 0) return "ability";
  if (event.kind === "statusTick" && event.amount > 0) return event.status;
  return "none";
}
