import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { linkApprovalSchema } from "@/domain/data-quality/linkApproval";
import { canonicalJson, contentHash, DataChangeBlockedError, DataChangeInputError, type PreparedChangeSet } from "@/domain/data-quality/dataChangeSet";
import { executeDataChangeSet, type ChangeDirection, type ChangeResult, type ContentDatabase, type PhysicalJournal } from "@/application/data-quality/dataChangeService";
export type { PhysicalJournal } from "@/application/data-quality/dataChangeService";

const journalHash = z.string().regex(/^[a-f0-9]{64}$/);
const backupEvidenceSchema = z.strictObject({
  createdAt: z.iso.datetime(), manifestHash: journalHash, collectionHashes: z.record(z.string(), journalHash),
  decision: linkApprovalSchema.optional(),
});
export type BackupEvidence = z.infer<typeof backupEvidenceSchema>;

function flushNewFile(file: string, value: unknown): void
{
  const descriptor = openSync(file, "wx", 0o600);
  try { writeFileSync(descriptor, JSON.stringify(value, null, 2) + "\n", "utf8"); fsyncSync(descriptor); }
  finally { closeSync(descriptor); }
}

function syncDirectory(directory: string): void
{
  if (process.platform === "win32") return;
  const descriptor = openSync(directory, "r");
  try { fsyncSync(descriptor); }
  finally { closeSync(descriptor); }
}

/** Callers hold the journal lock while checking the destination and atomically
 * renaming a flushed sibling. Partial files can only appear as temporary files.
 */
function installDurably(file: string, value: unknown, replace = false): void
{
  const temporary = `${file}.${randomUUID()}.tmp`;
  try
  {
    flushNewFile(temporary, value);
    if (!replace && lstatSync(file, { throwIfNoEntry: false }))
      throw new DataChangeBlockedError(["Journal evidence already exists."]);
    renameSync(temporary, file);
    syncDirectory(dirname(file));
  }
  finally { if (existsSync(temporary)) unlinkSync(temporary); }
}

function readJournalJson(file: string): unknown
{
  try { return JSON.parse(readFileSync(file, "utf8")); }
  catch { throw new DataChangeBlockedError(["Journal evidence is unreadable or is invalid JSON."]); }
}

/** Bind local journals to the database address without storing credentials. */
export function databaseTargetHash(connection: string): string
{
  const match = /^(mongodb(?:\+srv)?):\/\/(?:[^@/]+@)?([^/?]+)\/([^?]+)(?:\?.*)?$/.exec(connection);
  if (!match) throw new DataChangeInputError("A MongoDB connection with an explicit database name is required.");
  return contentHash({ protocol: match[1], hosts: match[2]!.toLowerCase(), database: match[3] });
}

const stateSchema = z.strictObject({
  batchHash: journalHash, targetHash: journalHash,
  status: z.enum(["applied", "already_applied", "rolled_back", "already_rolled_back"]),
});

type JournalRow = { after: unknown } & (
  { reviewId: string; expectedHash: string; afterHash: string } |
  { model: string; id: string; before: unknown }
);

const directionSchema = z.enum(["apply", "rollback"]);
const eventSchema = z.strictObject({ direction: directionSchema, at: z.iso.datetime(), backup: backupEvidenceSchema });
const completionSchema = z.strictObject({
  direction: directionSchema, at: z.iso.datetime(), status: stateSchema.shape.status,
  rows: z.array(z.strictObject({ reviewId: z.string(), beforeHash: journalHash, afterHash: journalHash })),
  targetHash: stateSchema.shape.targetHash, batchHash: stateSchema.shape.batchHash,
  physicalHash: journalHash,
});
const failureSchema = z.strictObject({
  direction: directionSchema, at: z.iso.datetime(), outcome: z.literal("not_confirmed"), code: z.enum(["conflict", "database_failure"]),
});
const physicalEvidenceSchema = z.strictObject({
  schemaVersion: z.literal(1), targetHash: journalHash, batchHash: journalHash,
  physicalHash: journalHash, value: z.json(),
});

function completionDirection(status: ChangeResult["status"]): ChangeDirection
{
  return status === "applied" || status === "already_applied" ? "apply" : "rollback";
}

function readJournalEvents(directory: string, targetHash: string, batchHash: string, rows: readonly JournalRow[], physicalHash: string | undefined)
{
  const statuses = new Set<ChangeResult["status"]>();
  const uncertain = new Set<ChangeDirection>();
  const expected = canonicalJson(rows.map(row => "reviewId" in row
    ? { reviewId: row.reviewId, beforeHash: row.expectedHash, afterHash: row.afterHash }
    : { reviewId: row.model + "/" + row.id, beforeHash: contentHash(row.before), afterHash: contentHash(row.after) }));
  const files = new Set(readdirSync(directory));
  const read = (file: string): unknown => readJournalJson(join(directory, file));
  const events = new Map<string, ChangeDirection>();
  for (const file of files)
  {
    if (!file.endsWith("-started.json")) continue;
    const event = eventSchema.safeParse(read(file));
    if (!event.success) throw new DataChangeBlockedError(["Journal start event is invalid."]);
    verifyLinkDecision(event.data.backup, targetHash, batchHash, event.data.direction, rows);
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
        || result.data.targetHash !== targetHash || result.data.batchHash !== batchHash || result.data.physicalHash !== physicalHash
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

function verifyLinkDecision(
  { decision }: BackupEvidence, targetHash: string, batchHash: string, direction: ChangeDirection, rows: readonly JournalRow[],
)
{
  const links = rows.some(row => "model" in row);
  if (links !== !!decision || (decision && (decision.targetHash !== targetHash ||
      decision.planHash !== batchHash || decision.direction !== direction)))
    throw new DataChangeBlockedError(["Journal decision does not match the reviewed link operation."]);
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
        (completed, physicalJournal) => executeDataChangeSet(prepared, database, direction, physicalJournal, completed));
    },
  };
}

/** The locked intent and receipt protocol also protects the separate membership transaction. */
export async function runJournaledChange(
  root: string, targetHash: string, prepared: { batchHash: string; batch: unknown; rows: readonly JournalRow[] },
  direction: ChangeDirection, backup: BackupEvidence, execute: (completed: boolean, physicalJournal: PhysicalJournal) => Promise<ChangeResult>,
): Promise<ChangeResult>
{
  if (![targetHash, prepared.batchHash].every(hash => /^[a-f0-9]{64}$/.test(hash)))
    throw new DataChangeInputError("Invalid journal identity.");
  const directory = resolve(root, targetHash, prepared.batchHash);
  const created = mkdirSync(directory, { recursive: true });
  if (created && process.platform !== "win32")
  {
    const existing = dirname(resolve(created));
    for (let parent = dirname(directory); ; parent = dirname(parent))
    {
      syncDirectory(parent);
      if (parent === existing || parent === dirname(parent)) break;
    }
  }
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
    const physicalPath = join(directory, "physical.json");
    const intent = { schemaVersion: 1, targetHash, batchHash: prepared.batchHash, batch: prepared.batch, after: prepared.rows.map(row => row.after) };
    if (!existsSync(intentPath))
    {
      if (direction === "rollback") throw new DataChangeBlockedError(["Rollback requires the original apply journal."]);
      if (readdirSync(directory).some(file => file !== "operation.lock" && !file.endsWith(".tmp")))
        throw new DataChangeBlockedError(["Journal evidence exists without the original intent."]);
      installDurably(intentPath, intent);
    }
    else if (canonicalJson(readJournalJson(intentPath)) !== canonicalJson(intent))
    {
      throw new DataChangeBlockedError(["Journal intent does not match the reviewed batch and parsed output."]);
    }

    let physical: z.infer<typeof physicalEvidenceSchema> | undefined;
    if (existsSync(physicalPath))
    {
      try
      {
        physical = physicalEvidenceSchema.parse(readJournalJson(physicalPath));
        if (physical.targetHash !== targetHash || physical.batchHash !== prepared.batchHash ||
            physical.physicalHash !== contentHash(physical.value)) throw new Error("Unbound physical evidence.");
      }
      catch { throw new DataChangeBlockedError(["Journal physical evidence is invalid."]); }
    }
    const physicalJournal: PhysicalJournal = {
      load: () => structuredClone(physical?.value),
      save(value)
      {
        if (physical || direction !== "apply") throw new DataChangeBlockedError(["Physical evidence must be captured once before apply."]);
        const evidence = physicalEvidenceSchema.parse({ schemaVersion: 1, targetHash, batchHash: prepared.batchHash, physicalHash: contentHash(value), value });
        installDurably(physicalPath, evidence);
        physical = evidence;
      },
    };
    const state = existsSync(statePath) ? stateSchema.parse(readJournalJson(statePath)) : undefined;
    if (state && (state.batchHash !== prepared.batchHash || state.targetHash !== targetHash)) throw new DataChangeBlockedError(["Journal state belongs to another operation."]);
    const { statuses, uncertain } = readJournalEvents(directory, targetHash, prepared.batchHash, prepared.rows, physical?.physicalHash);
    if (state && !statuses.has(state.status))
      throw new DataChangeBlockedError(["Journal state has no matching completion proof."]);
    const applied = statuses.has("applied") || statuses.has("already_applied");
    const rolledBack = statuses.has("rolled_back") || statuses.has("already_rolled_back");
    if (rolledBack && direction === "apply") throw new DataChangeBlockedError(["This batch was rolled back. Prepare a new review identity before applying it again."]);
    if ((direction === "apply" && uncertain.has("rollback")) ||
        (direction === "rollback" && !applied && uncertain.has("apply")))
      throw new DataChangeBlockedError(["Journal has an uncertain operation. Resolve its outcome before changing direction."]);
    if (direction === "rollback" && !applied)
      throw new DataChangeBlockedError(["Rollback requires a completed apply receipt."]);
    const completed = (direction === "apply" ? applied : rolledBack) || uncertain.has(direction);
    const eventId = randomUUID();
    // Saving this event must succeed before any database operation.
    verifyLinkDecision(backup, targetHash, prepared.batchHash, direction, prepared.rows);
    installDurably(join(directory, `${eventId}-started.json`), eventSchema.parse({ direction, at: new Date().toISOString(), backup }));
    let result: ChangeResult;
    try
    {
      result = await execute(completed, physicalJournal);
      if (!physical) throw new DataChangeBlockedError(["Operation has no physical change evidence."]);
    }
    catch (error)
    {
      installDurably(join(directory, `${eventId}-failed.json`), { direction, at: new Date().toISOString(), outcome: "not_confirmed", code: error instanceof DataChangeBlockedError ? "conflict" : "database_failure" });
      throw error;
    }
    installDurably(join(directory, `${eventId}-completed.json`), { direction, at: new Date().toISOString(), targetHash, batchHash: prepared.batchHash, physicalHash: physical.physicalHash, ...result });
    installDurably(statePath, { targetHash, batchHash: prepared.batchHash, status: result.status }, true);
    return result;
  }
  finally
  {
    closeSync(lockDescriptor);
    unlinkSync(lock);
  }
}
