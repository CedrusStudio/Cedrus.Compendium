import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { membership } from "./relationship-links";
import { catalogKinds, type CatalogKind } from "./types";

const formattedCatalog = "16e952e2e05b2c59778e0ef07c70a8b9af7d20fd";
const earlierPerks = "aac5c80aa3f95d09859d8bdd3566247ca6b705ca";

const historicalRank = z.object({
  id: z.string().regex(/^\S+$/),
  name: z.string().regex(/\S/),
  grade: z.number().int().nonnegative(),
  description: z.string(),
});

type CatalogRevision = { kind: CatalogKind; revision: string; path: string };

export type RelationshipHistorySource = CatalogRevision & { sha256: string; rows: number };

export type HistoricalRank = z.infer<typeof historicalRank> & CatalogRevision;

/** The four catalog blobs at formattedCatalog match the W16 preservation
 * commit 76c79e6 byte for byte and are reachable from the task branch. */
export function readRelationshipHistory()
{
  const cwd = fileURLToPath(new URL("../../", import.meta.url));
  const sources: CatalogRevision[] = catalogKinds.flatMap(kind => {
    const path = "formatted-data/" + membership[kind] + ".json";
    const snapshots = [{ kind, revision: formattedCatalog, path }];
    if (kind === "Perk") snapshots.push({ kind, revision: earlierPerks, path });
    return snapshots;
  });
  const historical: HistoricalRank[] = [];
  const evidence: RelationshipHistorySource[] = sources.map(source => {
    const data = execFileSync("git", [
      "--no-replace-objects", "--no-lazy-fetch", "cat-file", "blob", source.revision + ":" + source.path,
    ], { cwd, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    const parsed: unknown = JSON.parse(data.toString("utf8").replace(/^\uFEFF/, ""));
    const rows = historicalRank.array().parse(parsed);
    if (new Set(rows.map(row => row.id)).size !== rows.length)
      throw new Error("Historical catalog contains duplicate IDs.");
    for (const row of rows) historical.push({ ...row, ...source });
    return { ...source, sha256: createHash("sha256").update(data).digest("hex"), rows: rows.length };
  });
  return { historical, evidence };
}
