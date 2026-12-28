import {
  canonicalJson, contentCollections, contentHash, dataChangeSetSchema, DATA_CHANGE_BATCH_LIMIT,
  DataChangeBlockedError, prepareDataChangeSet, reviewSnapshot, type DataChangeRow, type DataChangeSet,
} from "@/domain/data-quality/dataChangeSet";
import { fullRoundCorrections, timingCorrections } from "@/domain/data-quality/timingChange";
import { duelRuleInputs, duelRulePatch } from "@/domain/data-quality/duelRuleChange";
import { restoredRanks } from "@/domain/combat-lab/engine/restoredManeuvers";
import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { revisedWarriorManeuverDescription, shortOncePerFightDescription } from "@/domain/combat-lab/engine/warriorManeuverDescriptions";
import type { WarriorManeuverReview } from "@/domain/combat-lab/engine/warriorManeuvers";
import { checkMembershipChange, draftRow, type Change, type RecordData, type Source } from "../catalog-local/drafts";
import { readCatalogManeuver } from "../catalog-local/maneuvers";
import { project } from "../catalog-local/rehearse";
import { graphHash } from "../catalog-local/membership";
import type { reviewM6Wording } from "./reviewM6Wording";

export type CatalogData = Map<string, RecordData[]>;
export type JournalRow = { model: string; id: string; before: RecordData; after: RecordData };
export type NamedBatch = { name: string; batch: DataChangeSet; hash: string; rows: number };

const targetKey = (model: string, id: string) => model + "/" + id;
const equal = (first: unknown, second: unknown) => canonicalJson(first) === canonicalJson(second);

function indexCatalog(data: CatalogData)
{
  const result = new Map<string, RecordData>();
  for (const [model, rows] of data)
  {
    for (const row of rows)
    {
      if (typeof row.id !== "string" || !row.id) throw new Error("Missing catalog identifier in " + model + ".");
      const key = targetKey(model, row.id);
      if (result.has(key)) throw new Error("Duplicate catalog identifier in " + model + ".");
      result.set(key, row);
    }
  }
  return result;
}

export function sameCatalog(actual: CatalogData, expected: CatalogData)
{
  if (actual.size !== expected.size) throw new Error("Catalog collections changed.");
  for (const [model, rows] of actual)
    if (!expected.has(model) || contentHash(rows) !== contentHash(expected.get(model)))
      throw new Error("Catalog rows changed in " + model + ".");
}

export function applyJournal(data: CatalogData, rows: readonly JournalRow[], direction: "forward" | "backward")
{
  const index = indexCatalog(data);
  const from = direction === "forward" ? "before" : "after";
  const to = direction === "forward" ? "after" : "before";
  const touched = new Set<string>();
  const changes = rows.map(row => {
    const target = targetKey(row.model, row.id);
    const source = index.get(target);
    const patch = row[to];
    const fields = Object.keys(patch);
    if (!source || !fields.length || !equal(Object.keys(row[from]).sort(), [...fields].sort()))
      throw new Error("Journal before-values differ for " + row.model + ".");
    for (const field of fields)
    {
      const fieldKey = target + "/" + field;
      if (touched.has(fieldKey) || !Object.hasOwn(source, field) ||
          !equal(source[field], row[from][field]) || equal(patch[field], row[from][field]))
        throw new Error("Journal before-values or fields differ for " + row.model + ".");
      touched.add(fieldKey);
    }
    return { model: row.model, id: row.id, patch };
  });
  const result = project(data, changes);
  const expected = rows.map(row => ({ model: row.model, id: row.id, before: row[from], after: row[to] }));
  if (!equal(result, expected)) throw new Error("Journal contains a repeated field, empty patch or divergent value.");
}

export function verifyPending(batch: DataChangeSet)
{
  if (batch.rows.some(row => row.review.content.decision !== "pending" || row.review.application.decision !== "pending"))
    throw new Error("Review candidate must keep both approvals pending.");
  try
  {
    prepareDataChangeSet(batch);
  }
  catch (error)
  {
    if (error instanceof DataChangeBlockedError) return;
    throw error;
  }
  throw new Error("Pending batch unexpectedly accepted for application.");
}

export function verifyEarlierPlan(
  original: CatalogData, qualified: CatalogData, priorJournal: readonly JournalRow[], priorBatches: readonly NamedBatch[],
  linkPlan: { before: string; after: string; changes: number }, source: Source,
)
{
  const membership: JournalRow[] = [];
  const content: JournalRow[] = [];
  for (const row of priorJournal)
  {
    if (Object.keys(row.after).some(field => field.endsWith("Ids")))
    {
      checkMembershipChange(row);
      membership.push(row);
    }
    else content.push(row);
  }
  const staging = structuredClone(original);
  if (membership.length !== linkPlan.changes || graphHash(staging) !== linkPlan.before)
    throw new Error("Link baseline or count differs from the verified plan.");
  applyJournal(staging, membership, "forward");
  if (graphHash(staging) !== linkPlan.after) throw new Error("Link graph differs after applying the verified link journal.");
  const state = indexCatalog(staging);
  const targets = new Set<string>();
  const patches = priorBatches.flatMap(({ batch }) => {
    verifyPending(batch);
    if (!equal(source, batch.source)) throw new Error("Guarded batch export source differs.");
    return batch.rows.map(row => {
      const key = targetKey(row.collection, row.id);
      const record = state.get(key);
      if (!record || targets.has(key)) throw new Error("Missing or repeated guarded target.");
      targets.add(key);
      const snapshot = reviewSnapshot(record);
      if (snapshot.hash !== row.expectedHash || !equal(snapshot.content, row.before) || !equal(snapshot.context, row.context)
        || row.identityAssertions.name !== record.name || row.identityAssertions.grade !== record.grade)
        throw new Error("Guarded content base drift.");
      return { model: row.collection, id: row.id, patch: row.proposed };
    });
  });
  const actual = project(staging, patches);
  if (!equal(actual, content)) throw new Error("Guarded batches differ from the content journal.");
  sameCatalog(staging, qualified);
  return { membership, content };
}

function reviewedProjection(record: RecordData)
{
  const { definition, valid } = readCatalogManeuver(record);
  if (!valid) throw new Error("Invalid reviewed maneuver effects or requirements.");
  const projected = duelManeuver(definition);
  return {
    description: projected.description,
    marker: projected.warrior ?? null,
    effects: projected.effects,
    unsupported: projected.simulatable === false,
    reason: projected.unsupportedReason ?? null,
    cost: projected.cost,
    requirements: projected.hardRequirements,
  };
}

export function reviewDescriptions(
  original: CatalogData, qualified: CatalogData, reviews: readonly WarriorManeuverReview[],
)
{
  const baseline = indexCatalog(original);
  const rows = qualified.get("Maneuver") ?? [];
  const ids = new Set<string>();
  return reviews.map(review => {
    const matches = rows.filter(row => row.name === review.name && row.grade === review.grade);
    const [current] = matches;
    const id = current?.id;
    const before = typeof id === "string" ? baseline.get(targetKey("Maneuver", id)) : undefined;
    if (matches.length !== 1 || !current || typeof id !== "string" || !before || ids.has(id) ||
        before.name !== review.name || before.grade !== review.grade)
      throw new Error("Reviewed rank missing, duplicated or changed identity: " + review.name + " " + review.grade + ".");
    ids.add(id);
    const short = shortOncePerFightDescription(review.rule, review.grade);
    const proposedDescription = short ?? review.proposal;
    const after = { ...current, description: proposedDescription };
    const sourceProjection = reviewedProjection(before);
    const currentProjection = reviewedProjection(current);
    const earlier = short && revisedWarriorManeuverDescription(review.rule, review.grade);
    if (short && (before.cooldown !== 0 || current.cooldown !== 0 ||
        (earlier && current.description !== earlier) || /raz na walkę/iu.test(short)))
      throw new Error("Unverified once-per-fight wording or cooldown: " + review.name + ".");
    if (sourceProjection.marker !== review.rule || sourceProjection.unsupported || sourceProjection.description !== review.proposal
      || !equal({ ...sourceProjection, description: earlier ?? review.proposal }, currentProjection)
      || !equal({ ...sourceProjection, description: proposedDescription }, reviewedProjection(after)))
      throw new Error("Description changes the executable projection of " + review.name + " " + review.grade + ".");
    const sourceContent = reviewSnapshot(before);
    const currentContent = reviewSnapshot(current);
    const afterContent = reviewSnapshot(after);
    const { description: originalDescription, ...originalFields } = sourceContent.content;
    const { description: qualifiedDescription, ...qualifiedFields } = currentContent.content;
    if (!equal(originalFields, qualifiedFields) || !equal(sourceContent.context, currentContent.context))
      throw new Error("Projection inputs outside description changed: " + review.name + " " + review.grade + ".");
    return {
      id, name: review.name, grade: review.grade, marker: review.rule,
      originalDescription, qualifiedDescription, proposedDescription,
      originalHash: sourceContent.hash, qualifiedHash: currentContent.hash, proposedHash: afterContent.hash,
    };
  });
}

/** A previous manual withdrawal is superseded only on its two exact reviewed inputs. */
export function reviewDuelRules(original: CatalogData, qualified: CatalogData)
{
  const before = original.get("Maneuver") ?? [];
  const previous = qualified.get("Maneuver") ?? [];
  return restoredRanks.map(rank => {
    const matches = (row: RecordData) => row.name === rank.name && row.grade === rank.grade;
    const source = before.filter(matches);
    const held = previous.filter(matches);
    const id = source[0]?.id;
    if (source.length !== 1 || held.length !== 1 || typeof id !== "string" || held[0].id !== id)
      throw new Error("Missing, ambiguous or changed duel rank.");
    const start = reviewSnapshot(source[0]);
    const prior = reviewSnapshot(held[0]);
    const input = duelRuleInputs[rank.rule];
    const patch = duelRulePatch(rank.rule);
    const proposed = { ...held[0], ...patch };
    const active = reviewedProjection(source[0]);
    if (start.hash !== input.original || prior.hash !== input.qualified ||
        !equal(start.context, prior.context) || !reviewedProjection(held[0]).unsupported ||
        active.marker !== rank.rule || active.unsupported || active.effects.length ||
        !equal(active, reviewedProjection(proposed)))
      throw new Error("Duel rule source, withdrawal or executable behavior changed.");
    return {
      id, name: rank.name, grade: rank.grade, marker: rank.rule,
      originalHash: start.hash, qualifiedHash: prior.hash, proposedHash: reviewSnapshot(proposed).hash,
      original: start.content, qualified: prior.content, proposed: patch,
    };
  });
}

/** Resolve action metadata separately from duration, trigger and simulation status. */
export function reviewTiming(original: CatalogData, qualified: CatalogData)
{
  const repeat = {
    name: "Diaboliczna Opoka", grade: 2,
    original: "47631832cd804bdc1a079b3569d9cd12453bd9f342b92567379541ecf7fee501",
    qualified: "c7f7dcacbbe54e13dda4df16248d56ecc11d1399c2dd65be0484a5df01517070",
    description: "Dodaj 1hp tarczy/3esencji maks. 9.",
  };
  return [...timingCorrections, ...fullRoundCorrections, repeat].map(item => {
    const { grade } = item;
    const matches = (row: RecordData) => row.name === item.name && row.grade === grade;
    const source = original.get("Maneuver")?.filter(matches) ?? [];
    const held = qualified.get("Maneuver")?.filter(matches) ?? [];
    const id = source[0]?.id;
    if (source.length !== 1 || held.length !== 1 || typeof id !== "string" || held[0].id !== id)
      throw new Error("Missing, ambiguous or changed timing rank.");
    const start = reviewSnapshot(source[0]);
    const prior = reviewSnapshot(held[0]);
    if (start.hash !== item.original || prior.hash !== item.qualified || !equal(start.context, prior.context))
      throw new Error("Timing review no longer matches both snapshots.");
    const patch = {
      description: item.description,
      ...("castTime" in item && { castTime: item.castTime }),
      ...("unsupportedReason" in item && { effects: [], simulatable: false, unsupportedReason: item.unsupportedReason }),
    };
    const after = { ...held[0], ...patch };
    const active = reviewedProjection(after);
    const previous = reviewedProjection(held[0]);
    if (active.marker || active.effects.length || active.unsupported !== previous.unsupported ||
        active.reason !== (patch.unsupportedReason ?? previous.reason) || active.cost.castTime !== (patch.castTime ?? held[0].castTime))
      throw new Error("Unexpected simulation change during timing review.");
    return {
      id, name: item.name, grade, original: start.content, qualified: prior.content,
      originalHash: start.hash, qualifiedHash: prior.hash, proposedHash: reviewSnapshot(after).hash,
      previousCastTime: prior.context.castTime, proposed: patch,
    };
  });
}

type RuleChange = ReturnType<typeof reviewDuelRules>[number];

type DescriptionChange = ReturnType<typeof reviewDescriptions>[number];

export function coalesceContent(
  previous: readonly DataChangeRow[], descriptions: readonly DescriptionChange[],
)
{
  const changes = new Map<string, Change>();
  for (const row of previous)
  {
    const key = targetKey(row.collection, row.id);
    if (changes.has(key)) throw new Error("Duplicate original content proposal.");
    changes.set(key, { model: row.collection, id: row.id, patch: { ...row.proposed } });
  }
  const touched = new Set<string>();
  for (const description of descriptions)
  {
    const { id, originalDescription, qualifiedDescription, proposedDescription } = description;
    const key = targetKey("Maneuver", id);
    if (touched.has(key)) throw new Error("Duplicate reviewed description.");
    touched.add(key);
    const existing = changes.get(key);
    const previousDescription = existing?.patch.description ?? originalDescription;
    if (previousDescription !== qualifiedDescription)
      throw new Error("Earlier description patch no longer produces the qualified text.");
    if (existing)
    {
      if (originalDescription === proposedDescription) delete existing.patch.description;
      else existing.patch.description = proposedDescription;
      if (!Object.keys(existing.patch).length) changes.delete(key);
    }
    else if (originalDescription !== proposedDescription)
      changes.set(key, { model: "Maneuver", id, patch: { description: proposedDescription } });
  }
  return [...changes.values()];
}

export function draftBatches(
  data: CatalogData, changes: readonly Change[], source: Source, revision: string, label: string,
): NamedBatch[]
{
  const index = indexCatalog(data);
  const batches: NamedBatch[] = [];
  for (const model of contentCollections)
  {
    const rows = changes.filter(change => change.model === model).map(change => {
      const record = index.get(targetKey(change.model, change.id));
      if (!record) throw new Error("Guarded draft target missing.");
      return draftRow(model, record, change.patch, revision);
    });
    for (let offset = 0; offset < rows.length; offset += DATA_CHANGE_BATCH_LIMIT)
    {
      const position = String(batches.length + 1).padStart(3, "0");
      const batch = dataChangeSetSchema.parse({
        schemaVersion: 1, batchId: `${label}-${model}-${source.exportCreatedAt}-${position}`, source,
        rows: rows.slice(offset, offset + DATA_CHANGE_BATCH_LIMIT),
      });
      verifyPending(batch);
      batches.push({ name: position + "-" + model + ".json", batch, hash: contentHash(batch), rows: batch.rows.length });
    }
  }
  if (batches.reduce((sum, item) => sum + item.rows, 0) !== changes.length)
    throw new Error("Unexpected content model.");
  return batches;
}

export function buildCandidate(
  original: CatalogData, qualified: CatalogData, descriptions: readonly DescriptionChange[],
  priorBatches: readonly NamedBatch[], membership: readonly JournalRow[], links: { before: string; after: string },
  source: Source, engineRevision: string, qualifiedRevision: string, rules: readonly RuleChange[] = [],
  timings: ReturnType<typeof reviewTiming> = [], wording: ReturnType<typeof reviewM6Wording> = [],
)
{
  const fullChanges = coalesceContent(priorBatches.flatMap(({ batch }) => batch.rows), descriptions);
  const deltaChanges: Change[] = descriptions.filter(row => row.qualifiedDescription !== row.proposedDescription)
    .map(row => ({ model: "Maneuver", id: row.id, patch: { description: row.proposedDescription } }));
  for (const rule of rules)
  {
    const target = fullChanges.find(change => change.model === "Maneuver" && change.id === rule.id);
    if (!target || !equal({ ...rule.original, ...target.patch }, rule.qualified))
      throw new Error("Duel rule must replace one complete verified withdrawal.");
    target.patch = rule.proposed;
    deltaChanges.push({ model: "Maneuver", id: rule.id, patch: rule.proposed });
  }
  for (const row of [...timings.map(item => ({ ...item, model: "Maneuver" })), ...wording])
  {
    const target = fullChanges.find(change => change.model === row.model && change.id === row.id);
    if (!target || !equal({ ...row.original, ...target.patch }, row.qualified))
      throw new Error("A correction must extend the verified rank patch.");
    target.patch = { ...target.patch, ...row.proposed };
    deltaChanges.push({ model: row.model, id: row.id, patch: row.proposed });
  }
  const full = structuredClone(original);
  applyJournal(full, membership, "forward");
  const pending = draftBatches(full, fullChanges, source, engineRevision, "catalog-consolidated");
  const content = project(full, pending.flatMap(({ batch }) => batch.rows
    .map(row => ({ model: row.collection, id: row.id, patch: row.proposed }))));
  if (content.length !== fullChanges.length) throw new Error("Consolidated plan contains an empty change.");

  const delta = structuredClone(qualified);
  const deltaPending = draftBatches(delta, deltaChanges, { ...source, sourceRevision: qualifiedRevision }, engineRevision, "catalog-delta");
  const deltaJournal = project(delta, deltaChanges);
  sameCatalog(full, delta);
  const restored = structuredClone(full);
  applyJournal(restored, content, "backward");
  if (graphHash(restored) !== links.after) throw new Error("Content rollback did not restore the post-link graph.");
  applyJournal(restored, membership, "backward");
  if (graphHash(restored) !== links.before) throw new Error("Link rollback did not restore the original graph.");
  sameCatalog(restored, original);
  applyJournal(delta, deltaJournal, "backward");
  sameCatalog(delta, qualified);
  return { full, pending, journal: [...content, ...membership], deltaPending, deltaJournal };
}
