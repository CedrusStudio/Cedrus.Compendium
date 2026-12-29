import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { linkPlan } from "../catalog-local/links";
import { inspect } from "../catalog-local/rehearse";
import { unresolvedAssignments } from "./m7Scope";

/** Check later application exports against the proposed zero-missing baseline.
 * Report counts only, including for restricted cards. Keep M9 replay separate.
 */
export function auditAfterM10(directory: string)
{
  const { data, hashes } = inspect(directory);
  const { report } = linkPlan(directory, []);
  const spell = report.otherLinks.checks.find(check => check.model === "Spell")!;
  const findings = unresolvedAssignments(data);
  const counts = {
    directAbilities: findings.filter(([, field]) => field !== "spellsIds").length,
    directSpells: findings.filter(([, field]) => field === "spellsIds").length,
    missingInPowers: spell.unresolvedNested.length,
    powerOnly: spell.nestedOnly.length,
    globalOnly: spell.legacyFlatOnly.length,
    spellReverse: spell.missingReverse.length + spell.orphanReverse.length + spell.otherReverseOnly.length,
    abilityReverse: report.catalogs.reduce((sum, item) => sum + item.addedReverse.length +
      item.removedOrphanReverse.length + item.unresolvedReverse.length, 0),
    duplicates: report.catalogs.reduce((sum, item) => sum + item.duplicateForward.length +
      item.deduplicatedReverse.length, 0),
  };
  if (contentHash(hashes) !== contentHash(inspect(directory).hashes))
    throw new Error("Export changed while inspecting assignments.");
  return counts;
}
