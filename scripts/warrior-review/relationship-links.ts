import type { MembershipKind } from "@/domain/characters/characterMembership";
import type { CharacterLinks, Entry, Source } from "./source";
import type { CatalogKind } from "./types";

export const membership: Record<CatalogKind, MembershipKind> = {
  Maneuver: "maneuvers", Stance: "stances", State: "states", Perk: "perks",
};

export type ForwardField = Exclude<keyof CharacterLinks, "id" | "tags">;
export type LinkReference = { characterId: string; rankId: string; count: number };

function occurrences(ids: readonly string[]): Map<string, number>
{
  const result = new Map<string, number>();
  for (const id of ids) result.set(id, (result.get(id) ?? 0) + 1);
  return result;
}

export function linkGraph(source: Source, kind: CatalogKind)
{
  const field: ForwardField = `${membership[kind]}Ids`;
  const ranks = new Map<string, {
    entry: Entry;
    forward: Map<string, number>;
    reverse: Map<string, number>;
    missingReverse: LinkReference[];
    reverseOnly: LinkReference[];
    duplicateReverse: LinkReference[];
  }>();
  for (const entry of source.entries)
  {
    if (entry.kind !== kind) continue;
    ranks.set(entry.id, {
      entry, forward: new Map(), reverse: occurrences(entry.characterIds),
      missingReverse: [], reverseOnly: [], duplicateReverse: [],
    });
  }

  const cards = new Map<string, Map<string, number>>();
  const broken: LinkReference[] = [];
  const duplicateForward: LinkReference[] = [];
  for (const card of source.characters)
  {
    const references = occurrences(card[field]);
    cards.set(card.id, references);
    for (const [rankId, count] of references)
    {
      const rank = ranks.get(rankId);
      const link = { characterId: card.id, rankId, count };
      if (count > 1) duplicateForward.push(link);
      if (!rank) broken.push(link);
      else
      {
        rank.forward.set(card.id, count);
        if (!rank.reverse.has(card.id)) rank.missingReverse.push(link);
      }
    }
  }

  for (const [rankId, rank] of ranks)
  {
    for (const [characterId, count] of rank.reverse)
    {
      const link = { characterId, rankId, count };
      if (count > 1) rank.duplicateReverse.push(link);
      if (!rank.forward.has(characterId)) rank.reverseOnly.push(link);
    }
  }
  return { field, ranks, cards, broken, duplicateForward };
}
