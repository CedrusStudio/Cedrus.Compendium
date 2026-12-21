import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";

export const backupManifestFile = "_manifest.json";

const manifestSchema = z.strictObject({
  createdAt: z.iso.datetime(),
  totalDocuments: z.number().int().min(0),
  collections: z.array(z.strictObject({
    model: z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/),
    count: z.number().int().min(0),
  })).min(1),
});

export class BackupSnapshotError extends Error {}

function readJson(file: string, label: string, exact: boolean)
{
  try
  {
    if (exact && !lstatSync(file).isFile()) throw new Error();
    const bytes = readFileSync(file);
    const value: unknown = JSON.parse(bytes.toString("utf8"));
    return { bytes, value };
  }
  catch
  {
    throw new BackupSnapshotError(`Cannot read ${label} as a regular JSON file.`);
  }
}

export function readBackupSnapshot(
  directory: string,
  { exact = false, onCollection }: {
    exact?: boolean;
    onCollection?: (model: string, records: Record<string, unknown>[], hash: string) => void;
  } = {},
)
{
  if (exact && !lstatSync(directory, { throwIfNoEntry: false })?.isDirectory())
  {
    throw new BackupSnapshotError("Select an existing export directory.");
  }

  const manifestJson = readJson(resolve(directory, backupManifestFile), "the backup manifest", exact);
  const parsed = manifestSchema.safeParse(manifestJson.value);
  if (!parsed.success) throw new BackupSnapshotError("Invalid backup manifest.");
  const manifest = parsed.data;

  const models = new Set(manifest.collections.map(item => item.model));
  const requiredModels = Prisma.dmmf.datamodel.models.map(model => model.name);
  if (models.size !== manifest.collections.length || requiredModels.some(model => !models.has(model)))
  {
    throw new BackupSnapshotError("Backup manifest has missing or duplicate application collections.");
  }
  if (exact)
  {
    if (models.size !== requiredModels.length)
    {
      throw new BackupSnapshotError("Backup manifest has unexpected collections.");
    }

    const expectedFiles = new Set([backupManifestFile, ...requiredModels.map(model => `${model}.json`)]);
    const entries = readdirSync(directory);
    if (entries.length !== expectedFiles.size || entries.some(entry => !expectedFiles.has(entry)))
    {
      throw new BackupSnapshotError("Backup directory has missing or unexpected entries.");
    }
  }

  let count = 0;
  for (const entry of manifest.collections)
  {
    const file = `${entry.model}.json`;
    const { bytes, value: records } = readJson(resolve(directory, file), file, exact);
    if (!Array.isArray(records) || records.length !== entry.count)
    {
      throw new BackupSnapshotError(`Backup count mismatch: ${entry.model}.`);
    }
    if (exact && records.some(record => record === null || typeof record !== "object" || Array.isArray(record)))
    {
      throw new BackupSnapshotError(`Backup contains invalid records: ${entry.model}.`);
    }
    count += records.length;
    onCollection?.(entry.model, records, createHash("sha256").update(bytes).digest("hex"));
  }
  if (count !== manifest.totalDocuments) throw new BackupSnapshotError("Backup manifest total mismatch.");
  return manifest;
}
