import { isDeepStrictEqual } from "node:util";
import { join } from "node:path";
import { z } from "zod";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { canonicalJson, contentHash, isDescriptionOnlyPatch, reviewSnapshot, type DataChangeRow } from "@/domain/data-quality/dataChangeSet";
import type { RecordData } from "../catalog-local/drafts";
import { inspect } from "../catalog-local/rehearse";
import { checkMode, type Check } from "./engineEffects";
import { checkManeuver } from "./engineManeuvers";
import type { CatalogData, NamedBatch } from "./guardedPlan";
import { codeIdentitySchema } from "./engineIdentity";
import { digest, readJson, readMigration } from "./readMigration";

const revision = z.string().regex(/^[0-9a-f]{40}$/u);
const rootSchema = z.object({
  approval: z.literal("pending"), databaseWrites: z.literal(0), rollbackChecked: z.literal(true),
  code: codeIdentitySchema,
  consolidated: z.object({ batches: z.int().positive(), contentRows: z.int().positive(), linkRows: z.int().positive() }),
  evidence: z.object({ migrationHash: digest, catalogHash: digest }),
  changedCooldowns: z.int().nonnegative().optional(),
});
const catalogSchema = z.object({
  engineRevision: revision, source: z.object({ exportCreatedAt: z.iso.datetime(), sourceRevision: revision }),
  original: z.record(z.string(), digest), rehearsal: z.record(z.string(), digest),
  pendingBatches: z.int().positive(), relationshipRows: z.int().positive(),
  databaseWrites: z.literal(0), rollbackChecked: z.literal(true),
});

function indexCatalog(data: CatalogData)
{
  const result = new Map<string, RecordData>();
  for (const [collection, rows] of data)
  {
    for (const record of rows)
    {
      if (typeof record.id !== "string" || !record.id) throw new Error("Missing catalog identifier.");
      const key = collection + "/" + record.id;
      if (result.has(key)) throw new Error("Duplicate catalog identifier.");
      result.set(key, record);
    }
  }
  return result;
}

type RowInput = { batch: NamedBatch; row: DataChangeRow; before: RecordData; after: RecordData };

export function checkRowBinding(row: DataChangeRow, before: RecordData, after: RecordData, engineRevision: string)
{
  const original = reviewSnapshot(before);
  const proposed = reviewSnapshot(after);
  if (row.id !== before.id || row.id !== after.id || row.expectedHash !== original.hash || original.hash === proposed.hash ||
      !isDeepStrictEqual(original.context, row.context) || !isDeepStrictEqual(original.content, row.before) ||
      row.identityAssertions.name !== before.name || row.identityAssertions.grade !== before.grade ||
      reviewSnapshot({ ...before, ...row.proposed }).hash !== proposed.hash)
    throw new Error("Catalog row differs from the verified batch.");
  if (row.review.content.decision !== "pending" || row.review.application.decision !== "pending" ||
      row.reviewState !== "unassessed" || row.review.acceptedRule ||
      row.verification.engineRevision !== engineRevision || row.verification.schemaRevision !== engineRevision)
    throw new Error("Expected an unassessed historical or M8 pending draft at the pinned revision.");

  const isEditorial = row.changeKind === "editorial";
  const schema = row.verification.checks.filter(check => check.kind === "schema");
  const engine = row.verification.checks.filter(check => check.kind === "engine");
  if (isEditorial !== isDescriptionOnlyPatch(row.proposed) || schema.length !== 1 || schema[0]?.result !== "PASS" ||
      engine.length !== (isEditorial ? 0 : 1) || (!isEditorial && engine[0]?.result !== "NOT_RUN"))
    throw new Error("Draft engine or schema check inventory differs.");
  return proposed.hash;
}

export function evidenceForRow({ batch, row, before, after }: RowInput, engineRevision: string)
{
  const afterHash = checkRowBinding(row, before, after, engineRevision);
  const checks: Check[] = [];
  if (row.changeKind === "editorial") return null;
  let failure: string | null = null;
  try
  {
    const effects = row.changeKind === "mapping" ? effectsAuthoringSchema.parse(row.proposed.effects) : [];
    if (row.changeKind === "mapping" && !((row.proposed.simulatable === false && !effects.length && row.proposed.unsupportedReason?.trim()) ||
        (row.proposed.simulatable === true && effects.length > 0 && row.proposed.unsupportedReason === null)))
      throw new Error("Incomplete supported or excluded mapping.");
    if (row.collection === "Maneuver") checkManeuver(checks, row, before, after, effects);
    else if (row.changeKind === "mapping" && (row.collection === "Stance" || row.collection === "State"))
      checkMode(checks, row.collection, after, effects, row.proposed.simulatable === false);
    else throw new Error("No engine fixture for this catalog collection and change kind.");
    if (!checks.length) throw new Error("No engine observations were produced for the row.");
  }
  catch (error)
  {
    failure = error instanceof Error ? error.message : "Engine fixture threw an unknown error.";
  }
  return {
    batch: batch.name, batchHash: batch.hash, reviewId: row.reviewId, rowHash: contentHash(row),
    collection: row.collection, id: row.id, identity: row.identityAssertions, changeKind: row.changeKind,
    beforeHash: row.expectedHash, afterHash, cooldownChanged: Object.hasOwn(row.proposed, "cooldown"),
    result: failure ? "FAIL" as const : "PASS" as const, failure, checks,
  };
}

export function assertQualifyingEngine(
  candidate: z.infer<typeof codeIdentitySchema>, current: z.infer<typeof codeIdentitySchema>, preview: boolean,
)
{
  if (preview) return;
  if (candidate.dirty || current.dirty) throw new Error("Qualifying evidence requires a clean candidate build and running checkout. Use --preview for development.");
  if (candidate.revision !== current.revision || candidate.sourceHash !== current.sourceHash)
    throw new Error("Running revision or source bytes differ from the pinned candidate. Use --preview for historical comparison.");
}

export function gatherEngineEvidence(
  candidate: string, receiptHash: string, source: string, current: z.infer<typeof codeIdentitySchema>, preview: boolean,
)
{
  const root = rootSchema.parse(readJson(join(candidate, "complete.json"), digest.parse(receiptHash)));
  assertQualifyingEngine(root.code, current, preview);
  const catalog = catalogSchema.parse(readJson(join(candidate, "catalog", "complete.json"), root.evidence.catalogHash));
  const { migration, batches } = readMigration(candidate, root.evidence.migrationHash);
  const sourceView = inspect(source);
  const proposedView = inspect(join(candidate, "catalog", "rehearsal"));
  const currentInventory = { batches: batches.length, contentRows: batches.reduce((sum, batch) => sum + batch.rows, 0), linkRows: migration.changes };
  if (root.code.revision !== catalog.engineRevision || !isDeepStrictEqual(root.consolidated, currentInventory) ||
      catalog.pendingBatches !== batches.length || catalog.relationshipRows !== currentInventory.linkRows ||
      !isDeepStrictEqual(catalog.original, sourceView.hashes) || !isDeepStrictEqual(catalog.rehearsal, proposedView.hashes) ||
      catalog.source.exportCreatedAt !== sourceView.manifest.createdAt)
    throw new Error("Source, candidate projection or inventory disagrees with the verified receipts.");

  const before = indexCatalog(sourceView.data);
  const after = indexCatalog(proposedView.data);
  const seen = new Set<string>();
  const entries = batches.flatMap(batch => {
    if (canonicalJson(batch.batch.source) !== canonicalJson(catalog.source)) throw new Error("Batch source differs from the receipt.");
    return batch.batch.rows.flatMap(row => {
      const key = row.collection + "/" + row.id;
      const original = before.get(key);
      const proposed = after.get(key);
      if (!original || !proposed || seen.has(key)) throw new Error("Missing or repeated catalog row.");
      seen.add(key);
      const item = evidenceForRow({ batch, row, before: original, after: proposed }, root.code.revision);
      return item ? [item] : [];
    });
  });
  const inventory = {
    editorial: seen.size - entries.length,
    mapping: entries.filter(row => row.changeKind === "mapping").length,
    duelRules: entries.filter(row => row.changeKind === "duel-rule").length,
    timing: entries.filter(row => row.changeKind === "timing").length,
    cooldown: entries.filter(row => row.cooldownChanged).length,
  };
  if (!isDeepStrictEqual(inventory, { editorial: 954, mapping: 512, duelRules: 4, timing: 5, cooldown: root.changedCooldowns ?? 0 }) ||
      ![0, 3].includes(inventory.cooldown))
    throw new Error("Engine fixture coverage differs from the complete M7/M8 candidate inventory.");
  const passed = entries.filter(row => row.result === "PASS").length;
  return {
    format: "catalog-engine-evidence-1", candidate: { receiptHash, ...root.code, ...root.evidence,
      sourceHashMapHash: contentHash(sourceView.hashes), rehearsalHashMapHash: contentHash(proposedView.hashes) },
    coverage: { ...inventory, affectedBatches: new Set(entries.map(row => row.batch)).size,
      rows: entries.length, passed, failed: entries.length - passed },
    status: passed === entries.length ? "PASS" as const : "FAIL" as const, databaseWrites: 0,
    entries,
  };
}
