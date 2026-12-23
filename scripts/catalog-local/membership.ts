import { z } from "zod";
import type { ChangeDirection, ChangeResult } from "@/application/data-quality/dataChangeService";
import { contentHash, DataChangeBlockedError } from "@/domain/data-quality/dataChangeSet";
import { runJournaledChange } from "@/infrastructure/data-quality/fileChangeJournal";
import { backupManifestFile, readBackupSnapshot } from "@/infrastructure/data-quality/backupSnapshot";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkMembershipChange, type Change, type RecordData } from "./drafts";
import { linkPlan } from "./links";
import { project } from "./rehearse";

export const linkModels = ["Character", "Maneuver", "Stance", "State", "Perk", "Spell", "Weapon", "PowerSpecification"] as const;
export type LinkModel = typeof linkModels[number];
export type LinkData = Map<string, RecordData[]>;
export type LinkStore = {
  read(): Promise<LinkData>;
  update(change: Change, restoreOriginal: boolean): Promise<void>;
};
export type LinkTransaction = (work: (store: LinkStore) => Promise<ChangeResult>) => Promise<ChangeResult>;

const cardFields = ["perksIds", "maneuversIds", "stancesIds", "statesIds", "spellsIds", "weaponsIds", "powerSpecificationsIds", "powers"];
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const approval = z.strictObject({
  decision: z.literal("approved"), reviewer: z.string().trim().min(1), evidence: z.string().trim().min(1),
});
const authorization = z.strictObject({
  planHash: digest, targetHash: digest, direction: z.enum(["apply", "rollback"]),
  content: approval, application: approval,
});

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
  const { changes } = linkPlan(directory, history);
  if (!changes.length) block("No membership changes.");
  for (const change of changes) checkMembershipChange(change);
  const before = graphHash(snapshot.data);
  const rows = project(snapshot.data, changes);
  const after = graphHash(snapshot.data);
  if (rows.length !== changes.length || before === after) block("Empty membership patch.");
  if (contentHash(snapshot.evidence) !== contentHash(linkSnapshot(directory).evidence)) block("Source changed during planning.");
  const batch = { format: "catalog-links-1", source: snapshot.evidence, before, after, changes: rows };
  return { batch, batchHash: contentHash(batch), rows };
}

export type MembershipPlan = ReturnType<typeof planMembership>;

export async function executeMembership(
  plan: MembershipPlan, transaction: LinkTransaction, direction: ChangeDirection, completed = false,
): Promise<ChangeResult>
{
  const forward = direction === "apply";
  const { before, after } = plan.batch;
  const source = forward ? before : after;
  const target = forward ? after : before;
  if (contentHash(plan.batch) !== plan.batchHash || contentHash(plan.rows) !== contentHash(plan.batch.changes))
    block("Modified membership plan.");
  return transaction(async store => {
    const current = graphHash(await store.read());
    if (current !== target)
    {
      if (completed || current !== source) block("Graph changed or contains mixed before/after assignments.");
      for (const row of plan.rows)
      {
        const change = { model: row.model, id: row.id, patch: forward ? row.after : row.before };
        checkMembershipChange(change, !forward);
        await store.update(change, !forward);
      }
      if (graphHash(await store.read()) !== target) block("Stored graph failed verification.");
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
  const review = authorization.parse(file);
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
    completed => executeMembership(plan, transaction, direction, completed));
}
