import { contentHash } from "@/domain/data-quality/dataChangeSet";
import type { Change, RecordData } from "../catalog-local/drafts";
import { linkPlan } from "../catalog-local/links";
import { graphHash, linkSnapshot, prepareMembership, type LinkData } from "../catalog-local/membership";
import { m7UnresolvedCounts, unresolvedAssignments } from "./m7Scope";

// Sealed M9 closing graph. Re-exporting the same records in a different order is safe.
const closingGraph = "a3b457d238c064526dfe550f576debea67f478579648d83bdbe18d1c41265c61";
const riders = new Map([["Jeździec Białej Iglicy", 2], ["Konny Rycerz Białej Iglicy", 3]]);
const ridingAndNecromancy = "658d69e553f5c0b62ea994ddff6a2ce25a7ed687239087e81997caa728bb74ea";
const otherCards = "47fd02afb131f32565d1638056c8a6cdc05251b857de51e5bf10ab9d98e71b37";

function once(ids: unknown, id: unknown)
{
  return Array.isArray(ids) && ids.filter(value => value === id).length === 1;
}

// Do not use the historical resolver's proposed replacements or infer new abilities.
export function retireAssignments(data: LinkData, selected: readonly string[][]): Change[]
{
  const cards = new Map(data.get("Character")?.map(card => [card.id, card]));
  const missing = new Set(unresolvedAssignments(data).map(link => contentHash(link)));
  const patches = new Map<string, RecordData>();
  for (const [id, field, target] of selected)
  {
    const card = cards.get(id);
    if (field === "spellsIds" && (!Array.isArray(card?.powers) ||
        card.powers.some(power => !Array.isArray(power?.spellsIds) || power.spellsIds.includes(target))))
      throw new Error("Cannot retire a spell still used by a power.");
    if (!card || !missing.delete(contentHash([id, field, target])) || !Array.isArray(card.apiKeys) || card.apiKeys.length)
      throw new Error("Cannot retire a live, unknown, repeated or restricted assignment.");
    const patch = patches.get(id) ?? {};
    const ids = patch[field] ?? card[field];
    if (!Array.isArray(ids) || !once(ids, target)) throw new Error("Ambiguous assignment.");
    patch[field] = ids.filter(value => value !== target);
    patches.set(id, patch);
  }
  return [...patches].map(([id, patch]) => ({ model: "Character", id, patch }));
}

export function m10Membership(directory: string)
{
  const snapshot = linkSnapshot(directory);
  const { data } = snapshot;
  m7UnresolvedCounts(data);
  if (graphHash(data) !== closingGraph) throw new Error("M9 graph drift. Requalify before planning.");
  const history = linkPlan(directory, []);
  if (history.changes.length) throw new Error("Unexpected automatic link repair.");
  const perks = data.get("Perk")!;
  const cards = new Map(data.get("Character")!.map(card => [card.id, card]));
  const duplicates = history.report.catalogs.find(group => group.kind === "Perk")!.quarantined
    .filter(link => link.status === "dead-duplicate").map(link => {
      const current = link.matches[0];
      const rank = perks.find(row => row.id === current?.id);
      if (link.matches.length !== 1 || !current?.assigned || !rank ||
          !once(cards.get(link.characterId)?.perksIds, rank.id) || !once(rank.characterIds, link.characterId) ||
          !link.historical.length || link.historical.some(old => old.description.trim() || old.grade !== rank.grade))
        throw new Error("Unconfirmed existing rank or reverse assignment.");
      return [link.characterId, "perksIds", link.rankId];
    });
  const held = unresolvedAssignments(data);
  const riding = held.filter(([id]) => riders.has(String(cards.get(id)?.name)));
  if (duplicates.length !== 18 || new Set(duplicates.map(([id]) => id)).size !== 9 ||
      contentHash(riding) !== ridingAndNecromancy) throw new Error("Warrior assignment scope changed.");
  for (const id of new Set(riding.map(([card]) => card)))
  {
    const card = cards.get(id)!;
    const rank = riders.get(String(card.name));
    const retained = data.get("Maneuver")!.filter(row => row.name === "Mistrzowskie Jeździectwo" &&
      row.grade === rank && once(card.maneuversIds, row.id) && once(row.characterIds, id));
    if (retained.length !== 1 || !Array.isArray(card.powers) || card.powers.length)
      throw new Error("Mounted warrior profile changed.");
  }
  const warriors = [...duplicates, ...riding];
  const reviewed = new Set(warriors.map(link => contentHash(link)));
  const other = held.filter(link => !reviewed.has(contentHash(link)));
  if (contentHash(other) !== otherCards || new Set(other.map(([id]) => id)).size !== 13)
    throw new Error("Non-warrior inventory changed.");
  const spells = history.report.otherLinks.checks.find(check => check.model === "Spell")!;
  if (spells.quarantined.length !== 1 || spells.unresolvedNested.length || spells.unresolvedDirect.length ||
      spells.nestedOnly.length || spells.legacyFlatOnly.length)
    throw new Error("Expected a single absent flat-only spell.");
  const changes = retireAssignments(data, [...warriors, ...other]);
  const plan = prepareMembership(directory, snapshot, changes);
  if (plan.rows.length !== 24 || unresolvedAssignments(data).length)
    throw new Error("Unexpected remaining assignments.");
  return { plan, duplicates, riding, other };
}
