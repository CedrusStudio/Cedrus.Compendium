import { z } from "zod";
import type { ChangeDirection, ChangeResult } from "@/application/data-quality/dataChangeService";
import { contentHash, DataChangeBlockedError } from "@/domain/data-quality/dataChangeSet";
import { linkApprovalSchema } from "@/domain/data-quality/linkApproval";
import { runJournaledChange, type PhysicalJournal } from "@/infrastructure/data-quality/fileChangeJournal";
import { backupManifestFile, readBackupSnapshot } from "@/infrastructure/data-quality/backupSnapshot";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkMembershipChange, type MembershipChange, type RecordData } from "./drafts";
import { linkPlan } from "./links";
import { project } from "./rehearse";

export const linkModels = ["Character", "Maneuver", "Stance", "State", "Perk", "Spell", "Weapon", "PowerSpecification"] as const;
export type LinkModel = typeof linkModels[number];
export type LinkData = Map<string, RecordData[]>;
const representation = z.enum(["array", "missing", "null"]);
export type LinkShape = Record<string, z.infer<typeof representation>>;
const physicalEvidence = z.strictObject({
  format: z.literal("catalog-link-fields-1"),
  before: z.array(z.record(z.string(), representation)),
});
export type LinkStore = {
  read(): Promise<LinkData>;
  readFields(rows: MembershipChange[]): Promise<LinkShape[]>;
  update(change: MembershipChange, restoreOriginal: boolean, original: LinkShape): Promise<void>;
};
export type LinkTransaction = (work: (store: LinkStore) => Promise<ChangeResult>) => Promise<ChangeResult>;

const cardFields = ["perksIds", "maneuversIds", "stancesIds", "statesIds", "spellsIds", "weaponsIds", "powerSpecificationsIds", "powers"];

function block(message: string): never { throw new DataChangeBlockedError([message]); }

/** Only graph and identity fields are compared. Order is significant inside an assignment. */
export function graphHash(data: LinkData)
{
  return contentHash(linkModels.map(model => {
    const rows = data.get(model);
    if (!rows || new Set(rows.map(row => row.id)).size !== rows.length) block("Missing model or duplicate ID.");
    const keys = model === "Character" ? ["id", "name", ...cardFields]
      : ["Weapon", "PowerSpecification"].includes(model) ? ["id", "name", "characterIds"]
        : ["id", "name", "grade", "description", "characterIds"];
    return { model, rows: rows.map(row => {
      if (typeof row.id !== "string" || !row.id || typeof row.name !== "string") block("Invalid identity.");
      return Object.fromEntries(keys.map(key => [key, row[key]]));
    }).sort((a, b) => String(a.id) < String(b.id) ? -1 : 1) };
  }));
}

export function linkSnapshot(directory: string)
{
  const data: LinkData = new Map();
  const collectionHashes: Record<string, string> = {};
  const manifest = readBackupSnapshot(directory, { exact: true, onCollection(model, rows, hash) {
    collectionHashes[model] = hash;
    if (linkModels.some(name => name === model)) data.set(model, rows);
  } });
  const manifestHash = createHash("sha256").update(readFileSync(join(directory, backupManifestFile))).digest("hex");
  return { data, evidence: { manifestHash, createdAt: manifest.createdAt, collectionHashes } };
}

export function planMembership(directory: string, history: string[])
{
  const snapshot = linkSnapshot(directory);
  const { changes, report } = linkPlan(directory, history);
  return { ...prepareMembership(directory, snapshot, changes), report };
}

export function prepareMembership(
  directory: string, snapshot: ReturnType<typeof linkSnapshot>, changes: Parameters<typeof project>[1],
)
{
  if (!changes.length) block("No membership changes.");
  const before = graphHash(snapshot.data);
  const rows = project(snapshot.data, changes);
  rows.forEach(checkMembershipChange);
  const after = graphHash(snapshot.data);
  if (rows.length !== changes.length || before === after) block("Empty membership patch.");
  if (contentHash(snapshot.evidence) !== contentHash(linkSnapshot(directory).evidence)) block("Source changed during planning.");
  const batch = { format: "catalog-links-1", source: snapshot.evidence, before, after, changes: rows };
  return { batch, batchHash: contentHash(batch), rows };
}

export type MembershipPlan = Pick<ReturnType<typeof planMembership>, "batch" | "batchHash" | "rows">;

// Prisma exposes both absent lists and explicit nulls as []. Only the original
// transaction can tell which representation must be restored on reversal.
function originalFields(
  rows: MembershipChange[], journal: PhysicalJournal, observed: LinkShape[], canCapture: boolean,
)
{
  const saved = journal.load();
  if (saved === undefined && !canCapture) block("Missing original assignment evidence.");
  const evidence = physicalEvidence.safeParse(saved === undefined
    ? { format: "catalog-link-fields-1", before: observed } : saved);
  if (!evidence.success || evidence.data.before.length !== rows.length) block("Invalid assignment evidence.");
  const { before } = evidence.data;
  for (const [index, row] of rows.entries())
  {
    const shape = before[index];
    if (Object.keys(shape).length !== Object.keys(row.before).length) block("Unexpected assignment fields.");
    for (const [key, ids] of Object.entries(row.before))
      if (!Object.hasOwn(shape, key) || (shape[key] !== "array" && (ids as string[]).length))
        block("Assignment evidence conflicts with the reviewed graph.");
  }
  if (saved === undefined) journal.save(evidence.data);
  return before;
}

export async function executeMembership(
  plan: MembershipPlan, transaction: LinkTransaction, direction: ChangeDirection, journal: PhysicalJournal, completed = false,
): Promise<ChangeResult>
{
  const forward = direction === "apply";
  const { before, after } = plan.batch;
  const source = forward ? before : after;
  const target = forward ? after : before;
  if (contentHash(plan.batch) !== plan.batchHash || contentHash(plan.rows) !== contentHash(plan.batch.changes))
    block("Modified membership plan.");
  plan.rows.forEach(checkMembershipChange);
  return transaction(async store => {
    const current = graphHash(await store.read());
    if (current !== target && (completed || current !== source)) block("Graph changed or contains mixed before/after assignments.");
    const observed = await store.readFields(plan.rows);
    const original = originalFields(plan.rows, journal, observed, forward && current === before && !completed);
    const written = plan.rows.map(row => Object.fromEntries(Object.keys(row.after).map(key => [key, "array"])));
    if (contentHash(observed) !== contentHash(current === before ? original : written))
      block("Assignment field presence has changed.");
    if (current !== target)
    {
      for (const [index, row] of plan.rows.entries()) await store.update(row, !forward, original[index]);
      if (graphHash(await store.read()) !== target ||
          contentHash(await store.readFields(plan.rows)) !== contentHash(forward ? written : original))
        block("Stored graph failed verification.");
    }
    const status = forward ? current === target ? "already_applied" : "applied"
      : current === target ? "already_rolled_back" : "rolled_back";
    return { status, rows: plan.rows.map(row => ({
      reviewId: row.model + "/" + row.id, beforeHash: contentHash(row.before), afterHash: contentHash(row.after),
    })) };
  });
}

export function requireMembershipApproval(
  file: unknown, plan: MembershipPlan, targetHash: string, direction: ChangeDirection,
)
{
  const review = linkApprovalSchema.parse(file);
  if (review.planHash !== plan.batchHash || review.targetHash !== targetHash || review.direction !== direction)
    block("Approval does not match the plan, database or direction.");
  return review;
}

export async function migrateMembership(options: {
  plan: MembershipPlan; transaction: LinkTransaction; approval: unknown; direction: ChangeDirection;
  targetHash: string; journal: string; backup: string;
})
{
  const { plan, transaction, direction, targetHash, journal } = options;
  const decision = requireMembershipApproval(options.approval, plan, targetHash, direction);
  const { data, evidence } = linkSnapshot(options.backup);
  const source = direction === "apply" ? plan.batch.before : plan.batch.after;
  if (Date.parse(evidence.createdAt) < Date.parse(plan.batch.source.createdAt) || graphHash(data) !== source)
    block("Required pre-operation graph absent from backup.");
  const reviewedBackup = { ...evidence, decision };
  return runJournaledChange(journal, targetHash, plan, direction, reviewedBackup,
    (completed, physical) => executeMembership(plan, transaction, direction, physical, completed));
}
