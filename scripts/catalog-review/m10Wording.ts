import { m10Description } from "@/domain/combat-lab/effects/m10Description";
import { contentHash, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import type { Change } from "../catalog-local/drafts";
import type { CatalogData } from "./guardedPlan";
import { isDeferredManeuver } from "./m7Editorial";

const deferredSource = "b7f50a284dee129b0f86061eb4431075443f58250446d5d5617c633d8d7a026c";

export { m10Description };

export function m10Editorial(data: CatalogData)
{
  const records = data.get("Maneuver")?.filter(row => typeof row.id === "string" && isDeferredManeuver(row.id)) ?? [];
  const pins = records.map(row => [row.id, reviewSnapshot(row).hash]).sort();
  if (records.length !== 19 || contentHash(pins) !== deferredSource)
    throw new Error("Deferred maneuver sources changed.");
  const changes: Change[] = [];

  for (const row of records)
  {
    if (row.effects !== null || row.simulatable !== null || row.unsupportedReason !== null)
      throw new Error("Reassess simulation coverage before editing.");
    const description = m10Description(String(row.name), Number(row.grade));
    if (!description) throw new Error("Missing M10 ruling.");
    changes.push({ model: "Maneuver", id: String(row.id), patch: { description } });
  }
  return changes;
}
