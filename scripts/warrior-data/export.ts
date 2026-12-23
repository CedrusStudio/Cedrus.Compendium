import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { backupManifestFile, readBackupSnapshot } from "@/infrastructure/data-quality/backupSnapshot";

export function inspectWarriorExport(directory: string)
{
  const hashes: Record<string, string> = {};
  const data = new Map<string, Record<string, unknown>[]>();
  const manifest = readBackupSnapshot(directory, { exact: true, onCollection(model, rows, hash) {
    hashes[model] = hash;
    data.set(model, rows);
  } });
  hashes._manifest = createHash("sha256").update(readFileSync(join(directory, backupManifestFile))).digest("hex");
  return { hashes, data, manifest };
}

export function requireOutputOutsideSources(output: string, inputs: string[])
{
  const parent = realpathSync(dirname(resolve(output)));
  for (const input of inputs)
  {
    const path = relative(realpathSync(input), parent);
    if (!isAbsolute(path) && path !== ".." && !path.startsWith(".." + sep))
      throw new Error("The new output must be outside every source.");
  }
}
