import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { contentHash, reviewSnapshot, type DataChangeSet } from "@/domain/data-quality/dataChangeSet";
import { readBackupSnapshot } from "@/infrastructure/data-quality/backupSnapshot";
import { buildReview } from "./build";
import { buildQualification } from "./qualification";
import { readSource } from "./source";
import { catalogKinds, type CatalogKind } from "./types";

type Records = Map<string, Record<string, unknown>[]>;
type RowHashes = Map<string, string>;

export function indexRecords(records: Record<string, unknown>[]): RowHashes
{
  const result: RowHashes = new Map();
  for (const record of records)
  {
    const { id } = record;
    if (typeof id !== "string" || !id.trim() || result.has(id)) throw new Error("Missing or repeated record ID.");
    result.set(id, contentHash(record));
  }
  return result;
}

export function differences(before: RowHashes, now: RowHashes)
{
  let added = 0, changed = 0, unchanged = 0;
  for (const [id, hash] of now)
  {
    if (!before.has(id)) added++;
    else if (before.get(id) !== hash) changed++;
    else unchanged++;
  }
  return { added, changed, unchanged, removed: before.size - unchanged - changed };
}

/** Keep only hashes for private models. The five-file warrior projection must
 * come from the same bytes as the strict full-backup verification. */
export function inspectExport(directory: string, revision: string)
{
  const records: Records = new Map();
  const hashes: Record<string, string> = {};
  const models = new Map<string, RowHashes>();
  const manifest = readBackupSnapshot(directory, { exact: true, onCollection(model, rows, hash) {
    models.set(model, indexRecords(rows));
    hashes[model] = hash;
    if (catalogKinds.some(kind => kind === model)) records.set(model, rows);
  } });
  const source = readSource(directory);
  const bytes = readFileSync(join(directory, "_manifest.json"));
  hashes._manifest = createHash("sha256").update(bytes).digest("hex");
  if (contentHash(manifest) !== contentHash(JSON.parse(bytes.toString("utf8"))) ||
      Object.entries(source.hashes).some(([model, hash]) => hashes[model] !== hash))
    throw new Error("Export changed during inspection.");
  const review = buildReview(source, revision);
  const qualification = buildQualification(source, review);
  const evidence = { hashes, createdAt: manifest.createdAt, total: manifest.totalDocuments };
  return { source, records, models, review, qualification, evidence };
}

type Export = ReturnType<typeof inspectExport>;

export function compareExports(previous: Export, current: Export)
{
  if (Date.parse(current.evidence.createdAt) < Date.parse(previous.evidence.createdAt))
    throw new Error("Current export predates baseline.");
  const collections = Array.from(current.models, ([model, rows]) => ({
    model, ...differences(previous.models.get(model)!, rows),
  }));
  const currentRows = new Map(current.review.rows.map(row => [row.kind + "/" + row.id, row]));
  const proposals = previous.review.rows.filter(row => row.description !== row.proposal).map(row => {
    const now = currentRows.get(row.kind + "/" + row.id);
    const status = !now ? "missing" : now.description === row.proposal ? "matches-text"
      : now.description === row.description ? "original-text" : "different-text";
    return { kind: row.kind, id: row.id, name: row.name, grade: row.grade, status };
  });
  return { collections, proposals };
}

/** Compare frozen drafts by immutable ID and the whole reviewed context.
 * A matching description alone cannot qualify a row for replay or rollout. */
export function reconcileDraft(batch: DataChangeSet, current: Records)
{
  return batch.rows.map(row => {
    const { collection, id, expectedHash, proposed } = row;
    const record = current.get(collection)?.find(entry => entry.id === id);
    const afterHash = contentHash({ context: row.context, content: { ...row.before, ...proposed } });
    const actual = record && reviewSnapshot(record).hash;
    const status = !record ? "missing" : actual === expectedHash ? "original"
      : actual === afterHash ? "matches-proposal" : "changed";
    return { collection, id, ...row.identityAssertions, status, expectedHash, afterHash };
  });
}

export function projectDraft(batch: DataChangeSet, current: Export)
{
  const updates = new Map(batch.rows.map(row => [row.collection + "/" + row.id, row.proposed]));
  const entries = current.source.entries.map(entry => ({
    ...entry, ...updates.get(entry.kind + "/" + entry.id),
  }));
  const projected = { ...current.source, entries };
  const after = buildQualification(projected, buildReview(projected, batch.source.sourceRevision));
  const keyed = (kind: CatalogKind, id: string) => kind + "/" + id;
  const previous = new Map(current.qualification.rows.map(row => [keyed(row.kind, row.id), row]));
  return after.rows.flatMap(row => {
    const before = previous.get(keyed(row.kind, row.id))!;
    return before.status === row.status && before.basis === row.basis ? [] :
      [{ kind: row.kind, id: row.id, from: before.status, to: row.status, previousBasis: before.basis, basis: row.basis }];
  });
}
