import {
  dataChangeSetSchema, reviewSnapshot, type DataChangeSet, type DataChangeRow,
} from "@/domain/data-quality/dataChangeSet";
import { preparePerkReview } from "@/domain/data-quality/perkReview";
import { preparePilotReview } from "@/domain/data-quality/pilotReview";
import {
  prepareWarriorManeuver, warriorManeuverReviews, w9WarriorManeuverReviews,
  w10WarriorManeuverReviews, w12WarriorManeuverReviews,
} from "@/domain/combat-lab/engine/warriorManeuvers";
import { projectDraft, reconcileDraft, type inspectExport } from "./audit";

const stages = {
  w8: warriorManeuverReviews, w9: w9WarriorManeuverReviews,
  w10: w10WarriorManeuverReviews, w12: w12WarriorManeuverReviews,
};

export function maneuverDraft(snapshot: Snapshot, source: DataChangeSet["source"], stage: keyof typeof stages)
{
  const reviews = stages[stage];
  const families = new Set(reviews.map(rule => rule.name));
  const candidates = snapshot.source.entries.filter(row => row.kind === "Maneuver" && families.has(row.name));
  if (candidates.length !== reviews.length) throw new Error("Unexpected inventory.");
  const rows = reviews.map((rule): DataChangeRow => {
    const matches = candidates.filter(row => row.name === rule.name && row.grade === rule.grade);
    const entry = matches[0];
    if (matches.length !== 1 || !entry || entry.invalidRequirements || entry.description !== rule.original ||
        entry.castTime !== rule.castTime || entry.cooldown !== rule.cooldown ||
        (entry.effects != null && (!Array.isArray(entry.effects) || entry.effects.length)) ||
        entry.simulatable != null || entry.unsupportedReason != null)
      throw new Error("Unexpected source rank.");
    const { id, name, grade } = entry;
    // The W1 projection normalizes null requirements to []. Guard the exact
    // stored context instead. A null and an empty array have different hashes.
    const raw = snapshot.records.get("Maneuver")?.find(row => row.id === id);
    if (!raw) throw new Error("Missing original rank.");
    const before = reviewSnapshot(raw);
    for (const description of [entry.description, rule.proposal])
    {
      const prepared = prepareWarriorManeuver({
        id, name, grade, description, tags: entry.tags, price: entry.price, structuredRequirements: entry.structuredRequirements,
        effects: [], hardRequirements: [], cost: { castTime: rule.castTime }, castTime: rule.castTime, cooldown: rule.cooldown,
      });
      if (prepared.warrior !== rule.rule || prepared.description !== rule.proposal)
        throw new Error("Unexpected duel projection.");
    }
    const pending = { reviewer: "", decision: "pending" as const, evidence: "" };
    return {
      reviewId: stage + "-" + id, collection: "Maneuver", id, identityAssertions: { name, grade },
      expectedHash: before.hash, context: before.context, before: before.content,
      proposed: { description: rule.proposal }, changeKind: "editorial", reviewState: "unassessed", issues: [],
      mechanics: { summary: rule.proposal, unknowns: [] },
      review: { content: { ...pending }, application: { ...pending }, acceptedRule: "" },
      verification: {
        schemaRevision: source.sourceRevision, engineRevision: source.sourceRevision,
        checks: [
          { name: "editorial patch", kind: "schema", result: "PASS", evidence: "dataChangeSetSchema" },
          { name: "duel projection", kind: "engine", result: "PASS", evidence: "Both descriptions select " + rule.rule },
        ],
      },
    };
  });
  return dataChangeSetSchema.parse({ schemaVersion: 1, batchId: stage + "-" + source.exportCreatedAt, source, rows });
}

type Snapshot = ReturnType<typeof inspectExport>;

export function compareDrafts(baseline: Snapshot, current: Snapshot)
{
  const source = { exportCreatedAt: current.evidence.createdAt, sourceRevision: current.review.sourceRevision };
  const sets = [
    { stage: "pilot", draft: preparePilotReview(baseline.records, source) },
    { stage: "w2", draft: preparePilotReview(baseline.records, source, "warriors") },
    { stage: "w3", draft: preparePerkReview(baseline.records, source) },
    ...Object.keys(stages).map(key => ({
      stage: key, draft: maneuverDraft(baseline, source, key as keyof typeof stages),
    })),
  ];
  return sets.map(({ stage, draft }) => {
    const rows = reconcileDraft(draft, current.records);
    const unchanged = rows.every(row => row.status === "original");
    const transitions = unchanged ? projectDraft(draft, current) : undefined;
    // The pilot overlaps W2. Keep mappings and perk semantics out of the
    // description-only maneuver rehearsal, even if a projection looks similar.
    const names = new Set(rows.map(row => row.name));
    const sameInventory = current.source.entries.filter(entry =>
      entry.kind === "Maneuver" && names.has(entry.name)).length === rows.length;
    const eligible = Object.hasOwn(stages, stage) && unchanged && sameInventory && !transitions?.length &&
      rows.every(row => row.expectedHash !== row.afterHash);
    return { stage, rows, transitions, draft: eligible ? draft : undefined };
  });
}
