import type { CombatEvent } from "@/domain/combat-lab/engine/CombatLog";
import type { ManeuverUse } from "@/domain/combat-lab/simulation/RawResult";

export function isManeuverUse(event: CombatEvent): event is Extract<CombatEvent, { kind: "maneuver" | "reaction" }>
{
  return event.kind === "maneuver" || event.kind === "reaction";
}

export function addManeuverUse(usage: Map<string, ManeuverUse>, use: ManeuverUse): void
{
  const key = JSON.stringify([use.side, use.kind, use.name]);
  const existing = usage.get(key);
  if (existing)
  {
    existing.count += use.count;
  }
  else
  {
    usage.set(key, { ...use });
  }
}
