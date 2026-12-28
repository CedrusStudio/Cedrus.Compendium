import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import { contentHash, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import type { RecordData } from "../catalog-local/drafts";
import type { CatalogData } from "./guardedPlan";
import { m6Mappings } from "./m6Mappings";

// One pin over the ordered (model, id, original snapshot, qualified snapshot) tuples.
// The other two M6 rows are action corrections with individual pins in timingChange.
const reviewedInputs = "dc7595876e03f5853073d55e40825480b83cb3f38af984470d0d9798240bc392";

function wording(model: "Maneuver" | "Perk" | "Stance", row: RecordData)
{
  const { name, grade } = row;
  if (typeof name !== "string" || typeof grade !== "number") return;
  const editorial = model !== "Stance" && m6EditorialWording(model, name, grade);
  if (editorial)
  {
    if (row.description !== editorial.m5) throw new Error("Unreviewed editorial input for " + name + ".");
    return { description: editorial.revised };
  }
  const manual = m6Mappings.find(item => item.model === model && item.name === name && item.grade === grade);
  if (!manual) return;
  if (row.simulatable !== false || !Array.isArray(row.effects) || row.effects.length)
    throw new Error("A manual clarification cannot withdraw or activate an effect.");
  return { description: manual.description, unsupportedReason: manual.unsupportedReason };
}

export function reviewM6Wording(original: CatalogData, qualified: CatalogData)
{
  const changes = [];
  for (const model of ["Maneuver", "Perk", "Stance"] as const)
  {
    const source = original.get(model) ?? [];
    for (const row of qualified.get(model) ?? [])
    {
      const proposed = wording(model, row);
      if (!proposed) continue;
      const matches = source.filter(item => item.name === row.name && item.grade === row.grade);
      const [before] = matches;
      if (matches.length !== 1 || typeof row.id !== "string" || before.id !== row.id)
        throw new Error("Missing, ambiguous or changed M6 rank.");
      const start = reviewSnapshot(before);
      const prior = reviewSnapshot(row);
      const after = reviewSnapshot({ ...row, ...proposed });
      changes.push({
        model, id: row.id, name: row.name, grade: row.grade,
        originalHash: start.hash, qualifiedHash: prior.hash, proposedHash: after.hash,
        original: start.content, qualified: prior.content, proposed,
      });
    }
  }
  const inputs = changes.toSorted((a, b) => a.id === b.id ? 0 : a.id < b.id ? -1 : 1)
    .map(row => [row.model, row.id, row.originalHash, row.qualifiedHash]);
  if (contentHash(inputs) !== reviewedInputs) throw new Error("M6 rank inventory or reviewed snapshots changed.");
  return changes;
}
