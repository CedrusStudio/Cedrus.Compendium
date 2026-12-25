import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { readRelationshipHistory } from "../warrior-review/relationship-history";
import { linkGraph } from "../warrior-review/relationship-links";
import { readSource, type Source } from "../warrior-review/source";
import { catalogKinds, type CatalogKind } from "../warrior-review/types";
import { inspectOtherLinks } from "./links-other";

export type RankEvidence = {
  kind: CatalogKind;
  id: string;
  name: string;
  grade: number;
  description: string;
  source: string;
};

type Change = { model: string; id: string; patch: Record<string, unknown> };
export type LinkFieldChange = { model: string; id: string; field: string; before: readonly string[]; after: readonly string[] };

const approvedMummyPerk = {
  characterId: "01KA25N7BDG3WXMBG81NG9P2Y5",
  previousId: "01KA1ZB73P7FHFWJKMGFTJJG5W",
  currentId: "01KS8AF69YPW460VSQR52367T7",
  name: "Czyrakownik",
  grade: 1,
};

const approvedFighterPerk = {
  // Ordered tuple of Pięściarz, the obsolete rank III and the assigned rank II.
  assignment: "09aeb24cdcb0e8f8515bd0b27976bd725b46921b08617386110a8d09acc144cc",
  name: "potężne uderzenie",
  previousGrade: 3,
  keptGrade: 2,
};

function identityName(name: string): string
{
  return name.trim().replace(/\s+/gu, " ").toLowerCase();
}

function patchesFrom(fields: readonly LinkFieldChange[]): Change[]
{
  const patches = new Map<string, Change>();
  for (const { model, id, field, after } of fields)
  {
    const key = `${model}/${id}`;
    const existing = patches.get(key);
    if (existing) existing.patch[field] = after;
    else patches.set(key, { model, id, patch: { [field]: after } });
  }
  return [...patches.values()];
}

function diagnoseBroken(
  link: { characterId: string; rankId: string; count: number },
  graph: ReturnType<typeof linkGraph>, history: ReadonlyMap<string, RankEvidence[]>,
)
{
  const records = history.get(link.rankId) ?? [];
  const [first] = records;
  const identity = first && identityName(first.name);
  const assigned = graph.cards.get(link.characterId) ?? new Map<string, number>();
  const family = [...graph.ranks.values()].filter(({ entry }) => identityName(entry.name) === identity);
  const matching = family.filter(({ entry }) => entry.grade === first?.grade).map(({ entry }) => entry);
  const differentAssigned = family.map(({ entry }) => entry)
    .filter(entry => entry.grade !== first?.grade && assigned.has(entry.id));
  const competingBroken = [...assigned.keys()].filter(id => id !== link.rankId && !graph.ranks.has(id) &&
    history.get(id)?.some(entry => identityName(entry.name) === identity && entry.grade !== first?.grade));
  const [candidate] = matching;
  const descriptionMatches = !!candidate && records.every(record => record.description.trim() === candidate.description.trim());
  const evidence = {
    ...link,
    historical: records.map(({ name, grade, source, description }) => ({ name, grade, source, description })),
    matches: matching.map(({ id, name, grade }) => ({ id, name, grade, assigned: assigned.has(id) })),
    differentAssigned: differentAssigned.map(({ id, name, grade }) => ({ id, name, grade })),
    competingBroken, descriptionMatches,
  };
  const outcome = (status: string, action: "preserved" | "removed" | "replaced" = "preserved", approvedId?: string) =>
    ({ ...evidence, status, action, approvedId });
  if (!first) return outcome("history-missing");
  if (records.some(record => identityName(record.name) !== identity || record.grade !== first.grade))
    return outcome("conflicting-history");
  const fighter = approvedFighterPerk;
  if (identity === fighter.name && first.grade === fighter.previousGrade &&
      differentAssigned.some(rank => rank.kind === "Perk" && rank.grade === fighter.keptGrade &&
        contentHash([link.characterId, link.rankId, rank.id]) === fighter.assignment))
    return outcome("owner-approved-fighter-potężne-uderzenie", "removed");
  if (differentAssigned.length || competingBroken.length) return outcome("different-rank-on-card");
  if (!candidate) return outcome("no-current-counterpart");
  if (matching.length !== 1) return outcome("ambiguous-current-counterpart");
  if (assigned.has(candidate.id)) return outcome("dead-duplicate");
  const approval = approvedMummyPerk;
  if (candidate.kind === "Perk" && link.characterId === approval.characterId && link.rankId === approval.previousId &&
      candidate.id === approval.currentId && candidate.name === approval.name && candidate.grade === approval.grade)
    return outcome("owner-approved-mummy-czyrakownik", "replaced", candidate.id);
  return outcome("unconfirmed-replacement");
}

/** Use valid card assignments as authority. Preserve the full before-list for rollback. */
export function planLinks(source: Source, historical: readonly RankEvidence[])
{
  const fields: LinkFieldChange[] = [];
  function change(model: string, id: string, field: string, before: readonly string[], after: readonly string[])
  {
    if (before.length === after.length && before.every((value, index) => value === after[index])) return;
    fields.push({ model, id, field, before, after });
  }

  const cardIds = new Set(source.characters.map(card => card.id));
  const catalogs = catalogKinds.map(kind => {
    const graph = linkGraph(source, kind);
    const history = new Map<string, RankEvidence[]>();
    for (const record of historical)
    {
      if (record.kind !== kind) continue;
      const previous = history.get(record.id);
      if (previous) previous.push(record);
      else history.set(record.id, [record]);
    }
    const quarantined = graph.broken.map(link => diagnoseBroken(link, graph, history));
    const decisions = new Map(quarantined.filter(link => link.action !== "preserved")
      .map(link => [`${link.characterId}/${link.rankId}`, link]));
    const field = graph.field;
    const characters = source.characters.map(card => {
      const seenLive = new Set<string>();
      const after = card[field].flatMap(id => {
        const decision = decisions.get(`${card.id}/${id}`);
        if (decision?.action === "removed") return [];
        const target = decision?.approvedId ?? id;
        if (!graph.ranks.has(target)) return [target];
        if (seenLive.has(target)) return [];
        seenLive.add(target);
        return [target];
      });
      change("Character", card.id, field, card[field], after);
      return { ...card, [field]: after };
    });

    const projected = linkGraph({ ...source, characters }, kind);
    const reverse = [...projected.ranks.values()].map(({ entry, forward, missingReverse, reverseOnly, duplicateReverse }) => {
      const orphan = reverseOnly.filter(link => !cardIds.has(link.characterId));
      const uncertain = reverseOnly.filter(link => cardIds.has(link.characterId));
      const collapsed = duplicateReverse.filter(link => forward.has(link.characterId));
      const seen = new Set<string>();
      const after = entry.characterIds.filter(id => {
        if (!cardIds.has(id) || seen.has(id)) return false;
        if (forward.has(id)) seen.add(id);
        return true;
      });
      after.push(...missingReverse.map(link => link.characterId));
      change(kind, entry.id, "characterIds", entry.characterIds, after);
      return { missingReverse, orphan, uncertain, collapsed };
    });
    return {
      kind, ranks: graph.ranks.size, quarantined,
      duplicateForward: graph.duplicateForward.map(link => ({ ...link, resolved: graph.ranks.has(link.rankId) })),
      addedReverse: reverse.flatMap(row => row.missingReverse),
      removedOrphanReverse: reverse.flatMap(row => row.orphan),
      unresolvedReverse: reverse.flatMap(row => row.uncertain),
      deduplicatedReverse: reverse.flatMap(row => row.collapsed),
    };
  });

  return { changes: patchesFrom(fields), report: { characters: source.characters.length, catalogs, fields } };
}

export function linkPlan(directory: string, history: string[])
{
  const source = readSource(directory);
  const pinned = readRelationshipHistory();
  const historical = history.map(directory => ({ directory, source: readSource(directory) }));
  const plan = planLinks(source, [
    ...pinned.historical.map(row => ({ ...row, source: `${row.revision}:${row.path}` })),
    ...historical.flatMap(({ directory, source }) => source.entries.map(row =>
      ({ ...row, source: directory }))),
  ]);
  const otherLinks = inspectOtherLinks(directory, source.hashes, history);
  const fields = [...plan.report.fields, ...otherLinks.fields];
  return {
    changes: patchesFrom(fields),
    report: {
      schemaVersion: 1, sourceHashes: source.hashes, pinnedHistory: pinned.evidence,
      additionalHistory: historical.map(({ directory, source }) => ({ directory, hashes: source.hashes })),
      ...plan.report, fields, otherLinks,
    },
  };
}
