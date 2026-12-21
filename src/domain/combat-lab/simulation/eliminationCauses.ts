import type { CombatEvent } from "@/domain/combat-lab/engine/CombatLog";
import type { DeathCause } from "@/domain/combat-lab/simulation/RawResult";

type CombatStart = Extract<CombatEvent, { kind: "combatStart" }>;
type CombatEnd = Extract<CombatEvent, { kind: "combatEnd" }> & {
  eliminations?: readonly { targetId: string; causeEventIndex?: number }[];
};

export function getEliminationCauses(
  events: CombatEvent[],
  start: CombatStart | undefined,
  end: CombatEnd | undefined,
): DeathCause[]
{
  if (!end || end.reason === "timeout") return [];
  if (end.eliminations)
  {
    return end.eliminations.map(({ targetId, causeEventIndex }) =>
    {
      if (causeEventIndex === undefined) return "none";
      const cause = events[causeEventIndex];
      return cause && "targetId" in cause && cause.targetId === targetId ? damageCause(cause) : "none";
    });
  }

  // Older logs do not identify the fatal event. Use only a fall in HP on the
  // final turn, and leave delayed or otherwise unobservable causes unknown.
  const eliminated = start?.combatants.filter(c => c.id !== end.winnerId) ?? [];
  const hp = new Map(eliminated.map(c => [c.id, c.maxHp]));
  const causes = new Map<string, DeathCause>();

  for (const event of events)
  {
    if (event.kind === "turnStart") causes.clear();
    if (!("remainingHp" in event)) continue;

    const previousHp = hp.get(event.targetId);
    if (previousHp === undefined) continue;
    hp.set(event.targetId, event.remainingHp);

    if (event.remainingHp > 0) causes.delete(event.targetId);
    if (event.remainingHp <= 0 && event.remainingHp < previousHp)
    {
      const cause = damageCause(event);
      if (cause !== "none") causes.set(event.targetId, cause);
    }
  }

  return eliminated.map(c => causes.get(c.id) ?? "none");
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
