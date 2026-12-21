import { DataChangeInputError, contentHash, contentCollections, reviewSnapshot, type PreparedChangeSet } from "@/domain/data-quality/dataChangeSet";
import type { ChangeDirection, ContentStore } from "@/application/data-quality/dataChangeService";
import type { BackupEvidence } from "./fileChangeJournal";

import { BackupSnapshotError, readBackupSnapshot } from "./backupSnapshot";

/** Uses only compendium records; private collections are verified by count and
 * discarded. Nothing from them is included in the returned store or journal.
 */
export function readReviewBackup(directory: string)
{
  const collectionHashes: Record<string, string> = {};
  const collections = new Map<string, Record<string, unknown>[]>();
  let manifest: ReturnType<typeof readBackupSnapshot>;
  try
  {
    manifest = readBackupSnapshot(directory, {
      onCollection(model, records, hash)
      {
        collectionHashes[model] = hash;
        if (contentCollections.includes(model as typeof contentCollections[number])) collections.set(model, records);
      },
    });
  }
  catch (error)
  {
    if (error instanceof BackupSnapshotError) throw new DataChangeInputError(error.message);
    throw error;
  }

  const evidence: BackupEvidence = { createdAt: manifest.createdAt, manifestHash: contentHash(manifest), collectionHashes };
  const store: ContentStore = {
    async read(collection, id)
    {
      const matches = collections.get(collection)?.filter(record => record.id === id) ?? [];
      if (matches.length > 1) throw new DataChangeInputError("Duplicate immutable ID in backup.");
      return matches[0] ?? null;
    },
    async write() { throw new DataChangeInputError("Offline backup stores are read-only."); },
  };
  return { evidence, store, collections };
}

export async function requireWriteBackup(backup: ReturnType<typeof readReviewBackup>, prepared: PreparedChangeSet, direction: ChangeDirection): Promise<void>
{
  for (const row of prepared.rows)
  {
    const record = await backup.store.read(row.collection, row.id);
    const expected = direction === "apply" ? row.expectedHash : row.afterHash;
    if (!record || reviewSnapshot(record).hash !== expected) throw new DataChangeInputError(`${row.reviewId}: Backup does not contain the required ${direction === "apply" ? "before" : "after"} values.`);
  }
  if (Date.parse(backup.evidence.createdAt) < Date.parse(prepared.batch.source.exportCreatedAt)) throw new DataChangeInputError("Write backup predates the reviewed source export.");
}
