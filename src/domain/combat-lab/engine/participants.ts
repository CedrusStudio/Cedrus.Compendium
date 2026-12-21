import type { CombatantSnapshot } from "./CombatantSnapshot";

/** Keep existing keys for distinct cards. A repeated card gets one stable key per
 * position, independent of policy, equipment, initiative and opponent order. */
function atSlot(snapshot: CombatantSnapshot, slot: string, reserved: Set<string>): CombatantSnapshot
{
  let id = `${snapshot.id}:${slot}`;
  while (reserved.has(id)) id += ":";
  reserved.add(id);
  return {
    ...snapshot,
    id,
    sourceCharacterId: snapshot.sourceCharacterId ?? snapshot.id,
    name: `${snapshot.name} (${slot})`,
  };
}

export function duelParticipants(a: CombatantSnapshot, b: CombatantSnapshot)
{
  if (a.id !== b.id) return { a, b };
  const reserved = new Set([a.id]);
  return { a: atSlot(a, "A", reserved), b: atSlot(b, "B", reserved) };
}

/** Resolve roster collisions once, before a build can appear on either side. */
export function rosterParticipants<T extends { snapshot: CombatantSnapshot }>(entries: T[]): T[]
{
  const reserved = new Set<string>();
  const repeated = new Set<string>();
  for (const { snapshot } of entries)
  {
    if (reserved.has(snapshot.id)) repeated.add(snapshot.id);
    reserved.add(snapshot.id);
  }
  if (!repeated.size) return entries;
  return entries.map((entry, index) => repeated.has(entry.snapshot.id)
    ? { ...entry, snapshot: atSlot(entry.snapshot, String(index + 1), reserved) }
    : entry);
}
