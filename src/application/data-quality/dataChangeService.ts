import { z } from "zod";
import { isTimingPatch } from "@/domain/data-quality/timingChange";
import { canonicalJson, DataChangeBlockedError, reviewSnapshot, type ContentCollection, type PreparedChangeSet } from "@/domain/data-quality/dataChangeSet";
import { contentDelta, physicalFieldSchema, physicalFromJson, physicalToJson, type ContentWriteKey, type PhysicalField } from "./physicalContent";

export type ChangeDirection = "apply" | "rollback";
export interface ContentReader
{
  read(collection: ContentCollection, id: string): Promise<Record<string, unknown> | null>;
}
export interface ContentStore extends ContentReader
{
  readFields(collection: ContentCollection, id: string, fields: readonly ContentWriteKey[]): Promise<PhysicalField[]>;
  write(collection: ContentCollection, id: string, fields: readonly PhysicalField[]): Promise<void>;
}
export interface ContentDatabase
{
  transaction<T>(work: (store: ContentStore) => Promise<T>): Promise<T>;
}
export interface PhysicalJournal
{
  load(): unknown | undefined;
  save(value: unknown): void;
}
export type ChangeResult = { status: "applied" | "already_applied" | "rolled_back" | "already_rolled_back"; rows: { reviewId: string; beforeHash: string; afterHash: string }[] };

const physicalChangeSchema = z.strictObject({
  schemaVersion: z.literal(1),
  rows: z.array(z.strictObject({ reviewId: z.string(), before: z.array(physicalFieldSchema), after: z.array(physicalFieldSchema) })),
});

type PhysicalChange = z.infer<typeof physicalChangeSchema>;

/** Rebuild the expected destination and check the recorded source against the
 * current reviewed delta before either can become a database write.
 */
function validatePhysicalChange(value: unknown, prepared: PreparedChangeSet): PhysicalChange
{
  const parsed = physicalChangeSchema.safeParse(value);
  if (!parsed.success || parsed.data.rows.length !== prepared.rows.length)
    throw new DataChangeBlockedError(["Content change has invalid physical journal evidence."]);
  prepared.rows.forEach((row, index) =>
  {
    const saved = parsed.data.rows[index]!;
    const delta = contentDelta(row);
    if (saved.reviewId !== row.reviewId || saved.before.length !== delta.length ||
        !delta.every(({ key, before }, fieldIndex) =>
        {
          const field = saved.before[fieldIndex]!;
          return field.key === key && canonicalJson(physicalToJson(field.value)) === canonicalJson(before);
        }) ||
        canonicalJson(saved.after) !== canonicalJson(delta.map(({ key, after }) => ({ key, value: physicalFromJson(after) }))))
      throw new DataChangeBlockedError([`${row.reviewId}: Physical journal evidence does not match the reviewed fields.`]);
  });
  return parsed.data;
}

async function capturePhysicalChange(prepared: PreparedChangeSet, store: ContentStore): Promise<PhysicalChange>
{
  const rows: PhysicalChange["rows"] = [];
  for (const row of prepared.rows)
  {
    const delta = contentDelta(row);
    rows.push({
      reviewId: row.reviewId,
      before: await store.readFields(row.collection, row.id, delta.map(field => field.key)),
      after: delta.map(({ key, after }) => ({ key, value: physicalFromJson(after) })),
    });
  }
  return validatePhysicalChange({ schemaVersion: 1, rows }, prepared);
}

async function verifyPhysicalChange(prepared: PreparedChangeSet, store: ContentStore, physical: PhysicalChange, side: "before" | "after")
{
  for (const [index, row] of prepared.rows.entries())
  {
    const expected = physical.rows[index]![side];
    const current = await store.readFields(row.collection, row.id, expected.map(field => field.key));
    if (canonicalJson(current) !== canonicalJson(expected))
      throw new DataChangeBlockedError([`${row.reviewId}: Stored field presence, BSON type or value differs from the journal's ${side} state.`]);
  }
}

/** Check every target before the first write. Mixed states are a conflict,
 * never an instruction to finish an apparently partial old batch silently.
 */
export async function inspectDataChangeSet(prepared: PreparedChangeSet, store: ContentReader, direction: ChangeDirection)
{
  const issues: string[] = [];
  const states: ("source" | "target")[] = [];
  for (const row of prepared.rows)
  {
    const record = await store.read(row.collection, row.id);
    if (!record)
    {
      issues.push(`${row.reviewId}: Unknown ID.`);
      continue;
    }
    const current = reviewSnapshot(record);
    const source = direction === "apply" ? row.expectedHash : row.afterHash;
    const target = direction === "apply" ? row.afterHash : row.expectedHash;
    if (record.name !== row.identityAssertions.name || record.grade !== row.identityAssertions.grade) issues.push(`${row.reviewId}: Identity assertion failed.`);
    if (current.hash === source)
    {
      // The exact old pair must remain readable for inspection and rollback only.
      if (direction === "apply" && row.changeKind === "timing" && !isTimingPatch(row.collection, row.expectedHash, row.patch))
        issues.push(`${row.reviewId}: Superseded action correction. Prepare a current proposal.`);
      states.push("source");
    }
    else if (current.hash === target) states.push("target");
    else issues.push(`${row.reviewId}: Stale content or changed rule context.`);
  }
  if (states.includes("source") && states.includes("target")) issues.push("Mixed before/after state; review the entire batch.");
  if (issues.length > 0) throw new DataChangeBlockedError(issues);
  return states.every(state => state === "target") ? "already" : "ready";
}

export async function executeDataChangeSet(
  prepared: PreparedChangeSet, database: ContentDatabase, direction: ChangeDirection,
  journal: PhysicalJournal, previouslyCompleted = false,
): Promise<ChangeResult>
{
  const saved = journal.load();
  if (saved === undefined && (direction === "rollback" || previouslyCompleted))
    throw new DataChangeBlockedError(["Operation requires the field evidence captured before the original apply."]);
  const recorded = saved === undefined ? undefined : validatePhysicalChange(saved, prepared);
  const source = direction === "apply" ? "before" : "after";
  const target = direction === "apply" ? "after" : "before";
  return database.transaction(async store =>
  {
    const state = await inspectDataChangeSet(prepared, store, direction);
    if (previouslyCompleted && state !== "already") throw new DataChangeBlockedError(["A completed operation no longer matches its recorded result; refusing to repeat it."]);
    if (!recorded && state === "already")
      throw new DataChangeBlockedError(["After values are present but the journal is missing the original field evidence."]);
    const physical = recorded ?? await capturePhysicalChange(prepared, store);
    if (recorded) await verifyPhysicalChange(prepared, store, physical, state === "ready" ? source : target);
    else journal.save(physical);
    if (state === "ready")
    {
      for (const [index, row] of prepared.rows.entries())
      {
        await store.write(row.collection, row.id, physical.rows[index]![target]);
      }
      // Verify the stored representation while failure can still abort every
      // write. MongoDB aborts conflicting writes to these documents as well.
      if (await inspectDataChangeSet(prepared, store, direction) !== "already") throw new DataChangeBlockedError(["Stored result did not match the reviewed target values."]);
      await verifyPhysicalChange(prepared, store, physical, target);
    }
    return {
      status: direction === "apply" ? state === "already" ? "already_applied" : "applied" : state === "already" ? "already_rolled_back" : "rolled_back",
      rows: prepared.rows.map(row => ({ reviewId: row.reviewId, beforeHash: row.expectedHash, afterHash: row.afterHash })),
    };
  });
}
