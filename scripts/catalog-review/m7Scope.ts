import { contentHash } from "@/domain/data-quality/dataChangeSet";
import type { Source } from "../catalog-local/drafts";
import type { MembershipPlan } from "../catalog-local/membership";
import { accumulationDescription } from "../catalog-local/maneuvers-rules";
import { project } from "../catalog-local/rehearse";
import { applyJournal, draftBatches, sameCatalog, verifyEarlierPlan, type CatalogData, type NamedBatch } from "./guardedPlan";
import { m7EditorialExclusions } from "./m7Editorial";

// The independent M5 projection binds the complete ordered before and after arrays.
// The quarantine pin binds every retained occurrence to its card, field and absent ID.
const linkProjection = "28a4b9c59e2aaf8515ea97913fc5e1269987e5e4d69db21dd9e01ed76a9eec2e";
// Includes the three corrected Akumulacja Postaw descriptions from owner review.
const reviewedContent = "3f0cc635fe11c3b0ff832e09bf03c29455cc8438031b49867ae3a9224e27f55b";
const retainedLinks = "75df59472f962a91a55cf520471cb6b4079bb68609512c98f145d5e5ac106242";
const fields = {
  Maneuver: "maneuversIds", Perk: "perksIds", Stance: "stancesIds", State: "statesIds", Spell: "spellsIds",
};

export function unresolvedAssignments(data: CatalogData)
{
  const cards = data.get("Character");
  if (!cards) throw new Error("Missing character collection.");
  const missing: string[][] = [];
  for (const [model, field] of Object.entries(fields))
  {
    const rows = data.get(model);
    if (!rows) throw new Error("Missing assignment catalog.");
    const targets = new Set(rows.map(row => row.id));
    for (const card of cards)
    {
      const ids = card[field];
      if (typeof card.id !== "string" || !Array.isArray(ids)) throw new Error("Missing direct assignment list.");
      for (const id of ids)
      {
        if (typeof id !== "string") throw new Error("Invalid direct assignment.");
        if (!targets.has(id)) missing.push([card.id, field, id]);
      }
    }
  }
  return missing.toSorted((a, b) => {
    const left = a.join("/"), right = b.join("/");
    return left === right ? 0 : left < right ? -1 : 1;
  });
}

/** Duel membership counts cover the four ability catalogs. Spells are verified separately here. */
export function m7UnresolvedCounts(data: CatalogData)
{
  const missing = unresolvedAssignments(data);
  if (contentHash(missing) !== retainedLinks) throw new Error("Retained assignment identities changed.");
  const counts = new Map<string, number>();
  for (const [card, field] of missing)
    if (field !== fields.Spell) counts.set(card, (counts.get(card) ?? 0) + 1);
  return counts;
}

export function scopeCandidate(
  original: CatalogData, comparison: readonly NamedBatch[], links: MembershipPlan, source: Source, revision: string,
)
{
  const ordered = links.rows.toSorted((a, b) => {
    const left = a.model + "/" + a.id, right = b.model + "/" + b.id;
    return left === right ? 0 : left < right ? -1 : 1;
  });
  if (contentHash(ordered) !== linkProjection) throw new Error("Link changes differ from the M7 projection.");
  const excluded = m7EditorialExclusions(comparison);
  const changes = comparison.flatMap(({ batch }) => batch.rows)
    .filter(row => !excluded.has(row.collection + "/" + row.id))
    .map(row => {
      // The pinned M6 comparison retains its original wording. Carry only the reviewed text into M7.
      const { name, grade } = row.identityAssertions;
      const patch = row.collection === "Maneuver" && name === "Akumulacja Postaw"
        ? { ...row.proposed, description: accumulationDescription(grade) }
        : row.proposed;
      return { model: row.collection, id: row.id, patch };
    });
  const full = structuredClone(original);
  applyJournal(full, links.rows, "forward");
  const pending = draftBatches(full, changes, source, revision, "catalog-m7");
  const targets = pending.flatMap(({ batch }) => batch.rows.map(row =>
    [row.collection, row.id, row.expectedHash, row.proposed] as const));
  targets.sort(([m, id], [other, key]) => m === other && id === key ? 0 : m + "/" + id < other + "/" + key ? -1 : 1);
  if (contentHash(targets) !== reviewedContent) throw new Error("M7 content differs from the reviewed scope.");
  const content = project(full, changes);
  if (content.length !== changes.length) throw new Error("Empty M7 change.");
  const journal = [...content, ...links.rows];
  const migration = {
    direction: "apply", approval: "pending", planHash: links.batchHash, changes: links.rows.length,
    before: links.batch.before, after: links.batch.after,
  };
  verifyEarlierPlan(original, full, journal, pending, migration, source);
  const restored = structuredClone(full);
  applyJournal(restored, content, "backward");
  applyJournal(restored, links.rows, "backward");
  sameCatalog(restored, original);
  return { full, pending, journal, migration, unresolved: m7UnresolvedCounts(full), excluded: [...excluded].sort() };
}
