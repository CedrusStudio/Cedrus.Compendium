import { applyJournal, sameCatalog, type CatalogData, type JournalRow } from "./guardedPlan";

/** Only collection order is incidental. Array order, including character assignments, is significant. */
function ordered(data: CatalogData): CatalogData
{
  const sorted: CatalogData = new Map();
  for (const [model, rows] of data)
  {
    const ids = new Set(rows.map(row => row.id));
    if (ids.size !== rows.length || [...ids].some(id => typeof id !== "string" || !id))
      throw new Error("Missing or repeated identifier in " + model + ".");
    sorted.set(model, rows.toSorted((a, b) => String(a.id) < String(b.id) ? -1 : 1));
  }
  return sorted;
}

/** Start with the actual isolated baseline so that any change outside the journal fails too. */
export function verifyCandidateCopies(
  baseline: CatalogData, applied: CatalogData, rollback: CatalogData, restored: CatalogData, journal: JournalRow[],
)
{
  const initial = ordered(baseline);
  const expected = structuredClone(initial);
  applyJournal(expected, journal, "forward");
  sameCatalog(ordered(applied), expected);
  applyJournal(expected, journal, "backward");
  sameCatalog(expected, initial);
  sameCatalog(ordered(rollback), initial);
  sameCatalog(ordered(restored), initial);
  return {
    collections: initial.size, records: [...initial.values()].reduce((sum, rows) => sum + rows.length, 0),
    changes: journal.length, applied: true, rollback: true, restored: true,
  };
}
