import type { HistoricalRank } from "./relationship-history";
import { linkGraph, type LinkReference } from "./relationship-links";
import { RelationshipPreview, type RecordHashes } from "./relationship-preview";
import { warriorCardIds } from "./scope";
import type { Source } from "./source";
import { catalogKinds } from "./types";

const brokenStatuses = [
  "already-assigned-same-rank", "already-assigned-different-rank", "same-rank-not-assigned",
  "no-matching-current-rank", "ambiguous", "unverified",
] as const;
type BrokenStatus = typeof brokenStatuses[number];

type LinkGraph = ReturnType<typeof linkGraph>;
type BrokenFinding = LinkReference & { status: BrokenStatus; exclusions: string[]; exactHistoricalId: boolean };

function identityName(name: string): string
{
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function diagnoseBroken(link: LinkReference, graph: LinkGraph, history: Map<string, HistoricalRank[]>)
{
  const { characterId, rankId, count } = link;
  const records = history.get(rankId) ?? [];
  const historical = records.map(({ revision, path, name, grade, description }) =>
    ({ revision, path, name, grade, hasDescription: !!description.trim() }));
  const identities = new Set(records.map(rank => JSON.stringify([identityName(rank.name), rank.grade])));
  const exactHistoricalId = records.length > 0;
  let status: BrokenStatus;
  const exclusions: string[] = [];
  if (identities.size !== 1)
  {
    status = exactHistoricalId ? "ambiguous" : "unverified";
    exclusions.push(exactHistoricalId ? "conflicting-historical-identities" : "exact-id-absent-from-pinned-snapshots");
    return { ...link, exactHistoricalId, historical, status, exclusions, sameRank: [], assignedDifferentRank: [] };
  }

  const old = records[0];
  const family = identityName(old.name);
  const assigned = graph.cards.get(characterId)!;
  const candidates = [...graph.ranks.values()].filter(({ entry }) => identityName(entry.name) === family);
  const sameRank = candidates.filter(({ entry }) => entry.grade === old.grade)
    .map(({ entry }) => ({ id: entry.id, grade: entry.grade, assigned: assigned.has(entry.id) }));
  const assignedDifferentRank = candidates.filter(({ entry }) => entry.grade !== old.grade && assigned.has(entry.id))
    .map(({ entry }) => ({ id: entry.id, grade: entry.grade }));

  if (sameRank.length > 1)
  {
    status = "ambiguous";
    exclusions.push("multiple-current-ranks-with-same-name-and-grade");
  }
  else if (sameRank[0]?.assigned)
  {
    status = "already-assigned-same-rank";
    const current = graph.ranks.get(sameRank[0].id)!.entry;
    if (count > 1 || (assigned.get(current.id) ?? 0) > 1)
      exclusions.push("repeated-forward-reference");
    if (assignedDifferentRank.length > 0)
      exclusions.push("other-rank-of-this-name-already-assigned");
    const competingHistoricalRank = [...assigned.keys()].some(id => id !== rankId &&
      !graph.ranks.has(id) && history.get(id)?.some(r => identityName(r.name) === family && r.grade !== old.grade));
    if (competingHistoricalRank)
      exclusions.push("other-broken-rank-of-this-name-on-card");
    if (records.some(record => record.description.trim() && record.description !== current.description))
      exclusions.push("historical-description-differs");
  }
  else if (assignedDifferentRank.length > 0)
  {
    status = "already-assigned-different-rank";
    exclusions.push("requires-owner-rank-decision");
  }
  else if (sameRank.length > 0)
  {
    status = "same-rank-not-assigned";
    exclusions.push("would-infer-a-new-assignment");
  }
  else
  {
    status = "no-matching-current-rank";
    exclusions.push("no-candidate-with-same-name-and-grade");
  }

  return { ...link, exactHistoricalId, historical, status, exclusions, sameRank, assignedDifferentRank };
}

export function buildRelationshipAudit(source: Source, historical: HistoricalRank[], hashes: RecordHashes)
{
  const warriors = warriorCardIds(source);
  const cards = new Map(source.characters.map(card => [card.id, card]));
  const preview = new RelationshipPreview();
  const results = catalogKinds.map(kind => {
    const graph = linkGraph(source, kind);
    const history = new Map<string, HistoricalRank[]>();
    for (const rank of historical)
    {
      if (rank.kind !== kind) continue;
      const records = history.get(rank.id);
      if (records) records.push(rank);
      else history.set(rank.id, [rank]);
    }

    const identify = ({ characterId }: LinkReference) => ({ warrior: warriors.has(characterId) });
    const broken = graph.broken.map(link => {
      const result = diagnoseBroken(link, graph, history);
      const staleForwardRemoval = result.status === "already-assigned-same-rank" && result.exclusions.length === 0;
      if (staleForwardRemoval)
      {
        const { id, grade } = result.sameRank[0];
        const candidate = { collection: kind, id };
        const { entry } = graph.ranks.get(id)!;
        preview.add({ collection: "Character", id: link.characterId }, graph.field, cards.get(link.characterId)![graph.field], {
          action: "remove-stale-forward", id: link.rankId, evidence: candidate,
          preconditions: {
            obsoleteRankAbsent: { collection: kind, id: link.rankId },
            uniqueCurrentRank: { ...candidate, normalizedName: identityName(entry.name), grade },
          },
        });
      }
      return { ...result, ...identify(link), staleForwardRemoval };
    });

    const duplicateForward = graph.duplicateForward.map(link => {
      const resolved = graph.ranks.has(link.rankId);
      if (resolved)
      {
        preview.add({ collection: "Character", id: link.characterId }, graph.field, cards.get(link.characterId)![graph.field], {
          action: "deduplicate-forward", id: link.rankId, evidence: { collection: kind, id: link.rankId },
        });
      }
      return { ...link, ...identify(link), exclusions: resolved ? [] : ["broken-forward-reference"] };
    });

    const missingReverse = [];
    const reverseOnly = [];
    const duplicateReverse = [];
    for (const rank of graph.ranks.values())
    {
      for (const link of rank.missingReverse)
      {
        const exclusions = link.count > 1 ? ["repeated-forward-reference"] : [];
        if (exclusions.length === 0)
        {
          preview.add({ collection: kind, id: link.rankId }, "characterIds", rank.entry.characterIds, {
            action: "add-reverse", id: link.characterId, evidence: { collection: "Character", id: link.characterId },
          });
        }
        missingReverse.push({ ...link, ...identify(link), exclusions });
      }
      for (const link of rank.reverseOnly)
      {
        const orphan = !cards.has(link.characterId);
        reverseOnly.push({
          ...link, ...identify(link), orphan,
          exclusions: [orphan ? "character-absent-from-export" : "forward-assignment-absent"],
        });
      }
      for (const link of rank.duplicateReverse)
      {
        duplicateReverse.push({ ...link, ...identify(link), exclusions: ["requires-review-of-repeated-inverse"] });
      }
    }

    return { kind, broken, duplicateForward, missingReverse, reverseOnly, duplicateReverse };
  });

  function counts({ broken, duplicateForward, missingReverse, reverseOnly, duplicateReverse }: typeof results[number],
    include: (link: { warrior: boolean }) => boolean)
  {
    const selected = broken.filter(include);
    const ids = (links: BrokenFinding[]) => new Set(links.map(link => link.rankId)).size;
    const extras = (links: { count: number; warrior: boolean }[]) =>
      links.filter(include).reduce((total, link) => total + link.count - 1, 0);
    const verified = selected.filter(link => link.exactHistoricalId);
    return {
      broken: selected.length,
      brokenIds: ids(selected),
      affectedCards: new Set(selected.map(link => link.characterId)).size,
      exactHistoricalLinks: verified.length,
      exactHistoricalIds: ids(verified),
      brokenStatuses: Object.fromEntries(brokenStatuses.map(status => [status, selected.filter(link => link.status === status).length])),
      staleForwardRemovalCandidates: selected.filter(link => link.staleForwardRemoval).length,
      duplicateForwardOccurrences: extras(duplicateForward),
      forwardDeduplicationCandidates: duplicateForward.filter(link => include(link) && link.exclusions.length === 0).length,
      missingReverse: missingReverse.filter(include).length,
      missingReverseCandidates: missingReverse.filter(link => include(link) && link.exclusions.length === 0).length,
      reverseOnly: reverseOnly.filter(include).length,
      orphanReverse: reverseOnly.filter(link => include(link) && link.orphan).length,
      duplicateReverseOccurrences: extras(duplicateReverse),
    };
  }

  const summary = results.map(result => ({
    kind: result.kind, all: counts(result, () => true), warriors: counts(result, link => link.warrior),
  }));
  return {
    summary, details: results, preview: preview.finalize(hashes),
    characters: source.characters.length, warriors: warriors.size,
  };
}
