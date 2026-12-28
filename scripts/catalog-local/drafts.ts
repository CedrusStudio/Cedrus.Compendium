import { isTimingPatch } from "@/domain/data-quality/timingChange";
import { isDuelRulePatch } from "@/domain/data-quality/duelRuleChange";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import {
  canonicalJson, dataChangeSetSchema, DATA_CHANGE_BATCH_LIMIT, reviewSnapshot,
  type ContentCollection, type DataChangeRow, type DataChangeSet,
} from "@/domain/data-quality/dataChangeSet";
import { maneuverPatch } from "./maneuvers";
import { modePatch } from "./modes";
import { perkPatch } from "./perks";

export type RecordData = Record<string, unknown>;
export type Change = { model: string; id: string; patch: RecordData };
export type MembershipChange = { model: string; id: string; before: RecordData; after: RecordData };
export type Source = DataChangeSet["source"];

function patchOf(model: ContentCollection, row: RecordData): RecordData
{
  switch (model)
  {
    case "Maneuver": return maneuverPatch(row);
    case "Perk": return perkPatch(row);
    default: return modePatch(model, row);
  }
}

const pending = { reviewer: "", decision: "pending" as const, evidence: "" };

export function draftRow(
  model: ContentCollection, record: RecordData, patch: RecordData, engineRevision: string,
): DataChangeRow
{
  const { content, context, hash } = reviewSnapshot(record);
  const editorial = Object.keys(patch).length === 1 && "description" in patch;
  const duelRule = isDuelRulePatch(model, hash, patch);
  const timing = isTimingPatch(model, hash, patch);
  if (!editorial && !duelRule && !timing)
  {
    if (model === "Perk") throw new Error("Perks allow description edits only.");
    patch = { effects: content.effects, simulatable: content.simulatable, unsupportedReason: content.unsupportedReason, ...patch };
    const effects = effectsAuthoringSchema.parse(patch.effects);
    if (canonicalJson(effects) !== canonicalJson(patch.effects))
      throw new Error("Effect values must already be canonical.");
    const valid = effects.length > 0
      ? patch.simulatable === true && patch.unsupportedReason === null
      : patch.simulatable === false && typeof patch.unsupportedReason === "string" && patch.unsupportedReason.trim();
    if (!valid) throw new Error("Incomplete effect qualification.");
  }
  if ("description" in patch && (typeof patch.description !== "string" || !patch.description.trim()))
    throw new Error("Expected nonblank description.");
  const name = String(record.name);
  const grade = Number(record.grade);
  return {
    reviewId: `local-${model}-${record.id}-${hash.slice(0, 12)}`,
    collection: model, id: String(record.id), identityAssertions: { name, grade }, expectedHash: hash,
    context, before: content, proposed: patch as DataChangeRow["proposed"],
    changeKind: editorial ? "editorial" : timing ? "timing" : duelRule ? "duel-rule" : "mapping",
    reviewState: "unassessed", issues: [],
    mechanics: { summary: String(patch.description ?? content.description), unknowns: [] },
    review: { content: { ...pending }, application: { ...pending }, acceptedRule: "" },
    verification: { schemaRevision: engineRevision, engineRevision, checks: [
      { name: "local shape", kind: "schema", result: "PASS", evidence: "Checked against review schema and effect authoring rules." },
      ...(!editorial ? [{ name: "individual adjudication", kind: "engine" as const, result: "NOT_RUN" as const,
        evidence: "A local rehearsal does not qualify every rank for application." }] : []),
    ] },
  };
}

/** Propose exactly one patch per changed rank. No effect data is inferred from a missing field. */
export function contentDrafts(
  model: ContentCollection, records: RecordData[], source: Source, engineRevision: string,
  reviewedManeuvers?: ReadonlyMap<string, RecordData>,
)
{
  const rows: DataChangeRow[] = [];
  for (const record of records)
  {
    const patch = patchOf(model, structuredClone(record));
    if (model === "Maneuver" && reviewedManeuvers?.has(String(record.id)))
      Object.assign(patch, reviewedManeuvers.get(String(record.id)));
    if (Object.keys(patch).length === 0) continue;
    const updated = { ...record, ...patch };
    if (canonicalJson(updated) === canonicalJson(record)) continue;
    const twice = { ...updated, ...patchOf(model, structuredClone(updated)) };
    if (canonicalJson(twice) !== canonicalJson(updated))
      throw new Error(`Unstable rewrite: ${model} ${record.name} ${record.grade}`);
    rows.push(draftRow(model, record, patch, engineRevision));
  }
  const batches: DataChangeSet[] = [];
  for (let i = 0; i < rows.length; i += DATA_CHANGE_BATCH_LIMIT)
  {
    batches.push(dataChangeSetSchema.parse({
      schemaVersion: 1, batchId: `local-${model}-${source.exportCreatedAt}-${batches.length + 1}`, source,
      rows: rows.slice(i, i + DATA_CHANGE_BATCH_LIMIT),
    }));
  }
  return batches;
}

const membershipFields: Record<string, readonly string[]> = {
  Character: ["perksIds", "maneuversIds", "stancesIds", "statesIds", "spellsIds"],
  Perk: ["characterIds"], Maneuver: ["characterIds"], Stance: ["characterIds"], State: ["characterIds"],
  Weapon: ["characterIds"], Spell: ["characterIds"], PowerSpecification: ["characterIds"],
};

function isRelationshipIds(value: unknown): value is string[]
{
  return Array.isArray(value) && value.every(id => typeof id === "string" && id.length > 0);
}

function preservesReverseDuplicates(before: string[], after: string[])
{
  const existing = new Set(before);
  const additions = new Set<string>();
  let next = 0;
  for (const id of after)
  {
    if (!existing.has(id))
    {
      if (additions.has(id)) return false;
      additions.add(id);
      continue;
    }
    const index = before.indexOf(id, next);
    if (index === -1) return false;
    next = index + 1;
  }
  return true;
}

export function checkMembershipChange({ model, id, before, after }: MembershipChange)
{
  const fields = Object.keys(after);
  if (!Object.hasOwn(membershipFields, model) || !id || !fields.length || Object.keys(before).length !== fields.length)
    throw new Error("Invalid relationship target.");
  for (const [field, ids] of Object.entries(after))
  {
    const previous = before[field];
    if (!membershipFields[model].includes(field) || !Object.hasOwn(before, field) ||
      !isRelationshipIds(previous) || !isRelationshipIds(ids) ||
      (new Set(ids).size !== ids.length && (model === "Character" || !preservesReverseDuplicates(previous, ids))))
      throw new Error("Invalid relationship field or repeated ID.");
    if (canonicalJson(previous) === canonicalJson(ids)) throw new Error("Unchanged relationship field.");
  }
}
