import { contentHash } from "@/domain/data-quality/dataChangeSet";
import type { RelationshipHistorySource } from "./relationship-history";
import type { ForwardField } from "./relationship-links";
import type { CatalogKind } from "./types";

export type RecordHashes = ReadonlyMap<string, ReadonlyMap<string, string>>;
type RecordName = "Character" | CatalogKind;
type Reference = { collection: RecordName; id: string };
type CatalogReference = { collection: CatalogKind; id: string };
type PreviewChange = { id: string; evidence: Reference } & (
  | {
    action: "remove-stale-forward";
    preconditions: {
      obsoleteRankAbsent: CatalogReference;
      uniqueCurrentRank: CatalogReference & { normalizedName: string; grade: number };
    };
  }
  | { action: "deduplicate-forward" | "add-reverse" }
);
type PendingField = {
  target: Reference;
  field: ForwardField | "characterIds";
  before: readonly string[];
  changes: PreviewChange[];
};

export class RelationshipPreview
{
  private readonly pending = new Map<string, PendingField>();

  add(target: Reference, field: PendingField["field"], before: readonly string[], change: PreviewChange)
  {
    const key = JSON.stringify([target.collection, target.id, field]);
    const existing = this.pending.get(key);
    if (existing) existing.changes.push(change);
    else this.pending.set(key, { target, field, before, changes: [change] });
  }

  finalize(hashes: RecordHashes)
  {
    function beforeHash({ collection, id }: Reference)
    {
      const hash = hashes.get(collection)?.get(id);
      if (!hash) throw new Error("Missing verified record hash for a preview precondition.");
      return hash;
    }

    return [...this.pending.values()].map(({ target, field, before, changes }) => {
      const stale = new Set(changes.filter(change => change.action === "remove-stale-forward").map(change => change.id));
      const repeated = new Set(changes.filter(change => change.action === "deduplicate-forward").map(change => change.id));
      const seen = new Set<string>();
      const after = before.filter(id => {
        if (stale.has(id) || seen.has(id)) return false;
        if (repeated.has(id)) seen.add(id);
        return true;
      });
      after.push(...changes.filter(change => change.action === "add-reverse").map(change => change.id));
      return {
        ...target, field, beforeHash: beforeHash(target), before, after,
        changes: changes.map(change => ({
          ...change, evidence: { ...change.evidence, beforeHash: beforeHash(change.evidence) },
        })),
      };
    });
  }
}

export function relationshipPreviewDocument(
  revision: string,
  sourceSha256: Readonly<Record<string, string>>,
  history: readonly RelationshipHistorySource[],
  rows: ReturnType<RelationshipPreview["finalize"]>,
)
{
  return {
    schemaVersion: 1, revision, status: "review-only",
    validity: "Regenerate this preview whenever the export or the pinned history changes.",
    sourceManifestSha256: sourceSha256._manifest, sourceSha256, history, rows,
  };
}

/** Compare against a freshly derived preview. This rechecks negative and
 * uniqueness conditions as well as the bytes backing the whole diagnosis. */
export function relationshipPreviewMatches(submitted: unknown, current: ReturnType<typeof relationshipPreviewDocument>): boolean
{
  return contentHash(submitted) === contentHash(current);
}
