import { z } from "zod";
import { profileGroups, validProfileLinks } from "@/domain/characters/profileLinks";
import type { CatalogData } from "./guardedPlan";
import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { linkPlan } from "../catalog-local/links";
import { inspect } from "../catalog-local/rehearse";
import { unresolvedAssignments } from "./m7Scope";

const ids = z.array(z.string());
const profiles = z.array(z.object({ id: z.string(), linkedEntityId: z.string().nullish() }));
const profileLists = z.record(z.enum(profileGroups), profiles);
const powers = z.array(z.object({ spellsIds: ids }));

// The link planner compares sets. Check the original lists before collapsing any duplicates.
export function auditEmbeddedLists(data: CatalogData)
{
  const repeatCount = (list: string[]) => list.length - new Set(list).size;
  const stances = new Set(data.get("Stance")!.map(row => row.id));
  const states = new Set(data.get("State")!.map(row => row.id));
  let spellDuplicates = 0;
  let cardsWithUnresolvedProfiles = 0;
  for (const spell of data.get("Spell")!) spellDuplicates += repeatCount(ids.parse(spell.characterIds));
  for (const card of data.get("Character")!)
  {
    spellDuplicates += repeatCount(ids.parse(card.spellsIds));
    for (const power of powers.parse(card.powers)) spellDuplicates += repeatCount(power.spellsIds);
    const groups = profileLists.parse(
      Object.fromEntries(profileGroups.map(group => [group, card[group]])));
    if (!validProfileLinks(groups, {
      stancesIds: ids.parse(card.stancesIds).filter(id => stances.has(id)),
      statesIds: ids.parse(card.statesIds).filter(id => states.has(id)),
    })) cardsWithUnresolvedProfiles++;
  }
  return { spellDuplicates, cardsWithUnresolvedProfiles };
}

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
    ...auditEmbeddedLists(data),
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
