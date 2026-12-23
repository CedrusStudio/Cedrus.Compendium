import type { CombatEvent, CombatLog } from "@/domain/combat-lab/engine/CombatLog";

export type PairedDifference = {
  /** Zero-based index in both logs. One kind is null when that log has ended. */
  index: number;
  baselineKind: CombatEvent["kind"] | null;
  variantKind: CombatEvent["kind"] | null;
};

type SideMapping = { baseline: ReadonlyMap<string, number>; variant: ReadonlyMap<string, number> };

// Identity receipts may also appear inside defense traces, mode effects and opponent perks.
const participantKeys = new Set(["id", "actorId", "targetId", "sourceId", "winnerId", "ownerId", "wearerId", "initiatorId"]);

export function samePairedData(left: unknown, right: unknown, sides?: SideMapping, key = ""): boolean
{
  if (sides && participantKeys.has(key) && typeof left === "string" && typeof right === "string")
  {
    const before = sides.baseline.get(left);
    const after = sides.variant.get(right);
    if (before !== undefined || after !== undefined) return before === after;
  }
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right))
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((value, index) => samePairedData(value, right[index], sides));
  if (left === null || right === null || typeof left !== "object" || typeof right !== "object") return false;

  const leftFields = left as Record<string, unknown>;
  const rightFields = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftFields).filter(field => leftFields[field] !== undefined);
  const rightKeys = Object.keys(rightFields).filter(field => rightFields[field] !== undefined);
  return leftKeys.length === rightKeys.length && leftKeys.every(field =>
    Object.hasOwn(rightFields, field) && samePairedData(leftFields[field], rightFields[field], sides, field));
}

function participantSlots(log: CombatLog): ReadonlyMap<string, number>
{
  const start = log.events[0];
  return new Map(start?.kind === "combatStart" ? start.combatants.map(({ id }, index) => [id, index]) : []);
}

function eventData(event: CombatEvent)
{
  if (event.kind !== "combatStart") return event;
  return { kind: event.kind, seed: event.seed, combatants: event.combatants.map(({ maxHp }) => ({ maxHp })) };
}

export type PairedEventFieldChange = { path: string[]; baseline: unknown; variant: unknown };

export function pairedEventFieldChanges(baseline: CombatLog, variant: CombatLog, index: number): PairedEventFieldChange[]
{
  const before = baseline.events[index];
  const after = variant.events[index];
  if (!before || !after || before.kind !== after.kind) return [];

  const sides = { baseline: participantSlots(baseline), variant: participantSlots(variant) };
  const changes: PairedEventFieldChange[] = [];
  function collect(left: unknown, right: unknown, path: string[]): void
  {
    if (samePairedData(left, right, sides, path.at(-1))) return;
    if (left !== null && right !== null && typeof left === "object" && typeof right === "object")
    {
      const leftFields = left as Record<string, unknown>;
      const rightFields = right as Record<string, unknown>;
      for (const field of new Set([...Object.keys(leftFields), ...Object.keys(rightFields)]))
        collect(leftFields[field], rightFields[field], [...path, field]);
      return;
    }
    changes.push({ path, baseline: left, variant: right });
  }
  collect(eventData(before), eventData(after), []);
  return changes;
}

export function firstPairedDifference(baseline: CombatLog, variant: CombatLog): PairedDifference | null
{
  const sides = { baseline: participantSlots(baseline), variant: participantSlots(variant) };
  const longest = Math.max(baseline.events.length, variant.events.length);
  for (let index = 0; index < longest; index++)
  {
    const before = baseline.events[index];
    const after = variant.events[index];
    if (!before || !after || before.kind !== after.kind || !samePairedData(eventData(before), eventData(after), sides))
      return { index, baselineKind: before?.kind ?? null, variantKind: after?.kind ?? null };
  }
  return null;
}
