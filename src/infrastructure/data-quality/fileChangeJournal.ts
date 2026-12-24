import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { canonicalJson, contentHash, DataChangeBlockedError, DataChangeInputError, type PreparedChangeSet } from "@/domain/data-quality/dataChangeSet";
import { executeDataChangeSet, type ChangeDirection, type ChangeResult, type ContentDatabase } from "@/application/data-quality/dataChangeService";

export type BackupEvidence = { createdAt: string; manifestHash: string; collectionHashes: Record<string, string> };

function writeDurably(file: string, value: unknown): void
{
  const descriptor = openSync(file, "wx", 0o600);
  try { writeFileSync(descriptor, JSON.stringify(value, null, 2) + "\n", "utf8"); fsyncSync(descriptor); }
  finally { closeSync(descriptor); }
}

function replaceDurably(file: string, value: unknown): void
{
  const temporary = `${file}.${randomUUID()}.tmp`;
  writeDurably(temporary, value);
  try { renameSync(temporary, file); }
  finally { if (existsSync(temporary)) unlinkSync(temporary); }
}

/** Bind local journals to the database address without storing credentials. */
export function databaseTargetHash(connection: string): string
{
  const match = /^(mongodb(?:\+srv)?):\/\/(?:[^@/]+@)?([^/?]+)\/([^?]+)(?:\?.*)?$/.exec(connection);
  if (!match) throw new DataChangeInputError("A MongoDB connection with an explicit database name is required.");
  return contentHash({ protocol: match[1], hosts: match[2]!.toLowerCase(), database: match[3] });
}

const stateSchema = z.strictObject({
  batchHash: z.string(), targetHash: z.string(),
  status: z.enum(["applied", "already_applied", "rolled_back", "already_rolled_back"]),
});

type JournalRow = { after: unknown } & (
  { reviewId: string; expectedHash: string; afterHash: string } |
  { model: string; id: string; before: unknown }
);

const directionSchema = z.enum(["apply", "rollback"]);
const eventSchema = z.object({ direction: directionSchema });
const legacyCompletionSchema = z.strictObject({
  direction: directionSchema, at: z.iso.datetime(), status: stateSchema.shape.status,
  rows: z.array(z.strictObject({ reviewId: z.string(), beforeHash: z.string(), afterHash: z.string() })),
});
const completionSchema = z.union([legacyCompletionSchema, legacyCompletionSchema.extend({
  targetHash: stateSchema.shape.targetHash, batchHash: stateSchema.shape.batchHash,
})]);
const failureSchema = z.object({ direction: directionSchema, code: z.enum(["conflict", "database_failure"]) });

function completionDirection(status: ChangeResult["status"]): ChangeDirection
{
  return status === "applied" || status === "already_applied" ? "apply" : "rollback";
}

function readJournalEvents(directory: string, targetHash: string, batchHash: string, rows: readonly JournalRow[])
{
  const statuses = new Set<ChangeResult["status"]>();
  const uncertain = new Set<ChangeDirection>();
  const expected = canonicalJson(rows.map(row => "reviewId" in row
    ? { reviewId: row.reviewId, beforeHash: row.expectedHash, afterHash: row.afterHash }
    : { reviewId: row.model + "/" + row.id, beforeHash: contentHash(row.before), afterHash: contentHash(row.after) }));
  const files = new Set(readdirSync(directory));
  const read = (file: string): unknown => JSON.parse(readFileSync(join(directory, file), "utf8"));
  const events = new Map<string, ChangeDirection>();
  for (const file of files)
  {
    if (!file.endsWith("-started.json")) continue;
    const event = eventSchema.safeParse(read(file));
    if (!event.success) throw new DataChangeBlockedError(["Journal start event is invalid."]);
    events.set(file.slice(0, -"-started.json".length), event.data.direction);
  }
  for (const file of files)
  {
    if (!file.endsWith("-completed.json") && !file.endsWith("-failed.json")) continue;
    if (!events.has(file.replace(/-(completed|failed)\.json$/, "")))
      throw new DataChangeBlockedError(["Journal outcome has no matching start event."]);
  }
  for (const [id, direction] of events)
  {
    const completed = id + "-completed.json";
    const failed = id + "-failed.json";
    if (files.has(completed))
    {
      const result = completionSchema.safeParse(read(completed));
      if (!result.success || result.data.direction !== direction || completionDirection(result.data.status) !== direction
        || ("targetHash" in result.data && (result.data.targetHash !== targetHash || result.data.batchHash !== batchHash))
        || canonicalJson(result.data.rows) !== expected || files.has(failed))
        throw new DataChangeBlockedError(["Journal completion proof does not match the reviewed operation."]);
      statuses.add(result.data.status);
    }
    else if (files.has(failed))
    {
      const result = failureSchema.safeParse(read(failed));
      if (!result.success || result.data.direction !== direction)
        throw new DataChangeBlockedError(["Journal failure event does not match its start event."]);
      if (result.data.code === "database_failure") uncertain.add(direction);
    }
    else uncertain.add(direction);
  }
  return { statuses, uncertain };
}

export interface ChangeJournal
{
  run(prepared: PreparedChangeSet, database: ContentDatabase, direction: ChangeDirection, backup: BackupEvidence): Promise<ChangeResult>;
}

/** A flushed intent precedes the transaction; a receipt follows commit.
 * If commit succeeds but receipt I/O fails, the next attempt recovers by
 * verifying the committed values under the original intent. A retry of an
 * uncertain outcome cannot issue writes.
 */
export function fileChangeJournal(root: string, targetHash: string): ChangeJournal
{
  if (!/^[a-f0-9]{64}$/.test(targetHash)) throw new DataChangeInputError("Invalid journal target hash.");
  return {
    async run(prepared, database, direction, backup)
    {
      return runJournaledChange(root, targetHash, prepared, direction, backup,
        completed => executeDataChangeSet(prepared, database, direction, completed));
    },
  };
}

/** The locked intent and receipt protocol also protects the separate membership transaction. */
export async function runJournaledChange(
  root: string, targetHash: string, prepared: { batchHash: string; batch: unknown; rows: readonly JournalRow[] },
  direction: ChangeDirection, backup: BackupEvidence, execute: (completed: boolean) => Promise<ChangeResult>,
): Promise<ChangeResult>
{
  if (![targetHash, prepared.batchHash].every(hash => /^[a-f0-9]{64}$/.test(hash)))
    throw new DataChangeInputError("Invalid journal identity.");
  const directory = resolve(root, targetHash, prepared.batchHash);
  mkdirSync(directory, { recursive: true });
  const lock = join(directory, "operation.lock");
  let lockDescriptor: number;
  try { lockDescriptor = openSync(lock, "wx", 0o600); }
  catch (error)
  {
    if (error && typeof error === "object" && "code" in error && error.code === "EEXIST") throw new DataChangeBlockedError(["Journal is locked. Preserve the files and check whether an earlier operation is still running."]);
    throw error;
  }
  try
  {
    writeFileSync(lockDescriptor, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
    fsyncSync(lockDescriptor);
    const intentPath = join(directory, "intent.json");
    const statePath = join(directory, "state.json");
    const intent = { schemaVersion: 1, targetHash, batchHash: prepared.batchHash, batch: prepared.batch, after: prepared.rows.map(row => row.after) };
    if (!existsSync(intentPath))
    {
      if (direction === "rollback") throw new DataChangeBlockedError(["Rollback requires the original apply journal."]);
      writeDurably(intentPath, intent);
    }
    else if (canonicalJson(JSON.parse(readFileSync(intentPath, "utf8"))) !== canonicalJson(intent))
    {
      throw new DataChangeBlockedError(["Journal intent does not match the reviewed batch and parsed output."]);
    }

    const state = existsSync(statePath) ? stateSchema.parse(JSON.parse(readFileSync(statePath, "utf8"))) : undefined;
    if (state && (state.batchHash !== prepared.batchHash || state.targetHash !== targetHash)) throw new DataChangeBlockedError(["Journal state belongs to another operation."]);
    const { statuses, uncertain } = readJournalEvents(directory, targetHash, prepared.batchHash, prepared.rows);
    if (state && !statuses.has(state.status))
      throw new DataChangeBlockedError(["Journal state has no matching completion proof."]);
    const applied = statuses.has("applied") || statuses.has("already_applied");
    const rolledBack = statuses.has("rolled_back") || statuses.has("already_rolled_back");
    if (rolledBack && direction === "apply") throw new DataChangeBlockedError(["This batch was rolled back. Prepare a new review identity before applying it again."]);
    if ((direction === "apply" && uncertain.has("rollback")) ||
        (direction === "rollback" && !applied && uncertain.has("apply")))
      throw new DataChangeBlockedError(["Journal has an uncertain operation. Resolve its outcome before changing direction."]);
    const completed = (direction === "apply" ? applied : rolledBack) || uncertain.has(direction);
    const eventId = randomUUID();
    // Saving this event must succeed before any database operation.
    writeDurably(join(directory, `${eventId}-started.json`), { direction, at: new Date().toISOString(), backup });
    let result: ChangeResult;
    try { result = await execute(completed); }
    catch (error)
    {
      writeDurably(join(directory, `${eventId}-failed.json`), { direction, at: new Date().toISOString(), outcome: "not_confirmed", code: error instanceof DataChangeBlockedError ? "conflict" : "database_failure" });
      throw error;
    }
    writeDurably(join(directory, `${eventId}-completed.json`), { direction, at: new Date().toISOString(), targetHash, batchHash: prepared.batchHash, ...result });
    replaceDurably(statePath, { targetHash, batchHash: prepared.batchHash, status: result.status });
    return result;
  }
  finally
  {
    closeSync(lockDescriptor);
    unlinkSync(lock);
  }
}
