import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { canonicalJson, contentHash, dataChangeSetSchema } from "@/domain/data-quality/dataChangeSet";
import type { NamedBatch } from "./guardedPlan";

export const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const filename = z.string().regex(/^\d{3}-(Maneuver|Stance|State|Perk)\.json$/u);
const migrationSchema = z.object({
  direction: z.literal("apply"), approval: z.literal("pending"),
  planHash: digest, before: digest, after: digest, changes: z.int().positive(),
  contentOrder: z.array(z.object({ name: filename, hash: digest, rows: z.int().positive() })).min(1),
  rollbackOrder: z.array(filename),
});

export const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

export function readBytes(file: string)
{
  if (!lstatSync(file).isFile()) throw new Error("Review inputs must be regular files.");
  return readFileSync(file);
}

export function readJson(file: string, expected?: string): unknown
{
  const bytes = readBytes(file);
  if (expected !== undefined && sha256(bytes) !== expected) throw new Error("Review receipt or evidence hash differs.");
  return JSON.parse(bytes.toString("utf8"));
}

function readBatches(path: string, order: z.infer<typeof migrationSchema>["contentOrder"]): NamedBatch[]
{
  const names = order.map(item => item.name);
  if (new Set(names).size !== names.length || canonicalJson(readdirSync(path).sort()) !== canonicalJson([...names].sort()))
    throw new Error("Guarded content file set differs from the verified order.");
  return order.map(item => {
    const raw = readJson(join(path, item.name));
    const batch = dataChangeSetSchema.parse(raw);
    if (contentHash(raw) !== item.hash || contentHash(batch) !== item.hash || batch.rows.length !== item.rows)
      throw new Error("Guarded batch hash or row count differs.");
    return { ...item, batch };
  });
}

// Rehearsal and preflight must agree on exactly which drafts belong to the pinned plan.
export function readMigration(directory: string, expected: string)
{
  const migration = migrationSchema.parse(readJson(join(directory, "migration.json"), digest.parse(expected)));
  const reverse = migration.contentOrder.map(item => item.name).reverse();
  if (canonicalJson(migration.rollbackOrder) !== canonicalJson(reverse))
    throw new Error("Existing migration rollback order differs.");
  const batches = readBatches(join(directory, "catalog", "pending"), migration.contentOrder);
  return { migration, batches };
}
