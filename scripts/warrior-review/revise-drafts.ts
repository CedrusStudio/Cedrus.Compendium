import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { revisedWarriorManeuverDescription } from "@/domain/combat-lab/engine/warriorManeuverDescriptions";
import {
  canonicalJson, DataChangeBlockedError, dataChangeSetSchema, prepareDataChangeSet, type DataChangeSet,
} from "@/domain/data-quality/dataChangeSet";
import { allowedCastTimes } from "@/domain/characters/Castable";
import { inspectExport, projectDraft, reconcileDraft } from "./audit";
import { maneuverDraft } from "./drafts";

const stages = ["w8", "w9", "w10", "w12"] as const;

function verifyPending(batch: DataChangeSet)
{
  try
  {
    prepareDataChangeSet(batch);
  }
  catch (error)
  {
    if (error instanceof DataChangeBlockedError && batch.rows.every(row =>
      error.issues.includes(row.reviewId + ": Both reviews require approval and evidence."))) return;
    throw error;
  }
  throw new Error("Pending batch passed the application guard.");
}

function prepareDrafts(backup: string, qualified: string, candidateBase: string)
{
  const previous = stages.map(stage =>
    dataChangeSetSchema.parse(JSON.parse(readFileSync(join(qualified, stage + ".json"), "utf8"))));
  const snapshot = inspectExport(backup, previous[0]!.source.sourceRevision);
  const source = { exportCreatedAt: snapshot.evidence.createdAt, sourceRevision: snapshot.review.sourceRevision };
  const entries = new Map(snapshot.source.entries.filter(entry => entry.kind === "Maneuver").map(entry => [entry.id, entry]));
  return stages.map((stage, index) => {
    const prior = previous[index]!;
    if (canonicalJson(prior) !== canonicalJson(maneuverDraft(snapshot, source, stage)) ||
        reconcileDraft(prior, snapshot.records).some(row => row.status !== "original"))
      throw new Error("The W16 draft no longer matches the original review and export.");
    verifyPending(prior);

    let revised = 0;
    const rows = prior.rows.map(row => {
      const entry = entries.get(row.id)!;
      const castTime = allowedCastTimes.find(time => time === entry.castTime);
      if (!castTime || entry.cooldown == null) throw new Error("Missing reviewed action or cooldown.");
      const project = (description: string) => {
        const { warrior, effects, simulatable, unsupportedReason } = duelManeuver(toManeuverDefinition({
          ...entry, description, castTime, cooldown: entry.cooldown!, effects: undefined,
          simulatable: undefined, unsupportedReason: undefined,
        }));
        return { warrior, effects, simulatable: simulatable ?? null, unsupportedReason: unsupportedReason ?? null };
      };
      const projection = project(row.before.description);
      const oldDescription = row.proposed.description;
      if (!projection.warrior || !oldDescription) throw new Error("Missing reviewed rule or earlier proposal.");
      const newDescription = revisedWarriorManeuverDescription(projection.warrior, entry.grade) ?? oldDescription;
      const expected = canonicalJson(projection);
      if (canonicalJson(project(oldDescription)) !== expected || canonicalJson(project(newDescription)) !== expected)
        throw new Error("A description changes the duel projection.");
      if (newDescription !== oldDescription) revised++;
      return {
        ...row,
        reviewId: "s3-" + row.reviewId,
        proposed: { description: newDescription },
        mechanics: { ...row.mechanics, summary: newDescription },
        verification: {
          ...row.verification, engineRevision: candidateBase,
          checks: [
            ...row.verification.checks.filter(check => check.kind === "schema"),
            { name: "duel projection", kind: "engine", result: "PASS",
              evidence: "S3 worktree based on " + candidateBase + ": original, W16 and S3 select " + projection.warrior + " with identical coverage." },
          ],
        },
      };
    });
    const batch = dataChangeSetSchema.parse({ ...prior, batchId: "s3-" + prior.batchId, rows });
    if (projectDraft(batch, snapshot).length) throw new Error("The batch changes offline qualification.");
    verifyPending(batch);
    return { stage, batch, revised };
  });
}

try
{
  const { values } = parseArgs({ options: {
    "from-backup": { type: "string" }, qualified: { type: "string" }, out: { type: "string" },
    "candidate-base": { type: "string" },
  } });
  const { "from-backup": backup, qualified, out, "candidate-base": candidateBase } = values;
  if (!backup || !qualified || !out || !candidateBase || !/^[0-9a-f]{40}$/.test(candidateBase))
    throw new Error("Missing or invalid arguments.");
  const drafts = prepareDrafts(backup, qualified, candidateBase);
  mkdirSync(out);
  for (const { stage, batch } of drafts)
    writeFileSync(join(out, stage + "-post-v2.json"), JSON.stringify(batch, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify({ batches: drafts.map(({ stage, batch, revised }) => ({
    stage, rows: batch.rows.length, revised, retained: batch.rows.length - revised,
  })), databaseWrites: 0 }));
}
catch
{
  // Validation can include fragments of the catalog. Keep identities out of logs.
  console.error("Could not prepare pending S3 drafts. Check the original --from-backup, W16 --qualified, --candidate-base (40 hex), and --out (new private directory with an existing parent).");
  process.exitCode = 1;
}
