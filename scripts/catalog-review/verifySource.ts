import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { canonicalJson, contentHash } from "@/domain/data-quality/dataChangeSet";
import { inspect } from "../catalog-local/rehearse";
import type { CatalogData } from "./guardedPlan";
import { orderByRecordId } from "./verifyCandidateCopies";

const digest = z.string().regex(/^[0-9a-f]{64}$/u);
const review = z.object({
  approval: z.literal("pending"), databaseWrites: z.literal(0), rollbackChecked: z.literal(true),
  code: z.object({ dirty: z.literal(false), revision: z.string().regex(/^[0-9a-f]{40}$/u) }),
  evidence: z.object({ catalogHash: digest }),
});
const catalog = z.object({
  engineRevision: z.string(), source: z.object({ exportCreatedAt: z.iso.datetime() }),
  original: z.record(z.string(), digest),
});

function pinned(file: string, expected: string): unknown
{
  if (!lstatSync(file).isFile()) throw new Error("Expected a regular receipt.");
  const bytes = readFileSync(file);
  if (createHash("sha256").update(bytes).digest("hex") !== digest.parse(expected))
    throw new Error("Review receipt changed.");
  return JSON.parse(bytes.toString("utf8"));
}

/** Compare the whole export, including access fields and models outside the link graph.
 * Return counts only. No raw fields or record identifiers belong in the operator report. */
export function sourceDrift(source: CatalogData, fresh: CatalogData)
{
  const before = orderByRecordId(source);
  const after = orderByRecordId(fresh);
  if (before.size !== after.size) throw new Error("Collection inventory changed.");
  const drift = [];
  for (const [model, rows] of before)
  {
    const current = after.get(model);
    if (!current) throw new Error("Collection missing.");
    const remaining = new Map(current.map(row => [row.id, row]));
    let removed = 0, modified = 0;
    for (const row of rows)
    {
      const match = remaining.get(row.id);
      if (!match) removed++;
      else if (canonicalJson(match) !== canonicalJson(row)) modified++;
      remaining.delete(row.id);
    }
    if (removed || modified || remaining.size)
      drift.push({ model, added: remaining.size, removed, modified });
  }
  return drift;
}

/** File-only comparison. Neither origin of the fresh export nor write authority can be inferred from equality. */
export function verifySource(candidate: string, receiptHash: string, source: string, fresh: string)
{
  if (realpathSync(source) === realpathSync(fresh)) throw new Error("Select an independent export.");
  const root = review.parse(pinned(join(candidate, "complete.json"), receiptHash));
  const evidence = catalog.parse(pinned(join(candidate, "catalog", "complete.json"), root.evidence.catalogHash));
  const original = inspect(source);
  if (root.code.revision !== evidence.engineRevision || evidence.source.exportCreatedAt !== original.manifest.createdAt ||
      canonicalJson(evidence.original) !== canonicalJson(original.hashes))
    throw new Error("Source differs from the reviewed export.");
  const observed = inspect(fresh);
  const timestamp = Date.parse(observed.manifest.createdAt);
  if (timestamp <= Date.parse(original.manifest.createdAt) || timestamp > Date.now())
    throw new Error("Expected a later export with a valid timestamp.");
  const drift = sourceDrift(original.data, observed.data);
  return {
    revision: root.code.revision, receiptHash, observedAt: observed.manifest.createdAt, observedHash: contentHash(observed.hashes),
    collections: observed.data.size, records: observed.manifest.totalDocuments, drift,
    matchesSource: !drift.length, targetVerified: false, authorized: false, databaseWrites: 0,
  };
}
