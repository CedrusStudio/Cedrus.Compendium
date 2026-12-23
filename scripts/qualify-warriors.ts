import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { compareExports, inspectExport } from "./warrior-review/audit";
import { compareDrafts } from "./warrior-review/drafts";
import { buildRelationshipAudit } from "./warrior-review/relationship-audit";
import { readRelationshipHistory } from "./warrior-review/relationship-history";
import { relationshipPreviewDocument, relationshipPreviewMatches } from "./warrior-review/relationship-preview";

function outputDirectory(destination: string, inputs: string[])
{
  const target = resolve(destination);
  const out = join(realpathSync(dirname(target)), basename(target));
  if (inputs.some(root => {
    const path = relative(root, out);
    return path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
  })) throw new Error("Select separate input and output directories.");
  return out;
}

function writer(out: string)
{
  mkdirSync(out, { mode: 0o700 });
  return (name: string, value: unknown) =>
    writeFileSync(join(out, name + ".json"), JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
}

function main()
{
  const { values, tokens } = parseArgs({ tokens: true, options: {
    baseline: { type: "string" }, current: { type: "string" },
    "source-revision": { type: "string" }, out: { type: "string" }, relationships: { type: "boolean" },
    "check-relationship-preview": { type: "string" },
  } });
  const revision = values["source-revision"];
  const checkPreview = values["check-relationship-preview"];
  const modes = [values.baseline, values.relationships, checkPreview].filter(Boolean).length;
  if (!revision || !/^[0-9a-f]{40}$/.test(revision) || !values.current ||
      modes !== 1 || (checkPreview ? values.out !== undefined || tokens.length !== 3 : !values.out || tokens.length !== 4))
    throw new Error("Invalid arguments.");

  const baseline = values.baseline && realpathSync(values.baseline);
  const current = realpathSync(values.current);
  if (baseline === current) throw new Error("Select separate input directories.");
  const out = values.out && outputDirectory(values.out, baseline ? [baseline, current] : [current]);

  const now = inspectExport(current, revision);
  if (values.relationships || checkPreview)
  {
    const { historical, evidence: history } = readRelationshipHistory();
    const { summary, details, preview, characters, warriors } = buildRelationshipAudit(now.source, historical, now.models);
    const provenance = { schemaVersion: 1, revision, sourceManifestSha256: now.source.manifestSha256 };
    const document = relationshipPreviewDocument(revision, now.evidence.hashes, history, preview);
    if (checkPreview)
    {
      try
      {
        if (!lstatSync(checkPreview).isFile() ||
            !relationshipPreviewMatches(JSON.parse(readFileSync(checkPreview, "utf8")), document))
          throw new Error();
        console.log(JSON.stringify({ valid: true, rows: preview.length, databaseWrites: 0 }));
      }
      catch
      {
        console.error("The relationship preview does not match the verified export and history. Regenerate it for this export.");
        process.exitCode = 1;
      }
      return;
    }
    const write = writer(out!);
    write("relationship-summary", {
      ...provenance, current: now.evidence, history, characters, warriors, summary,
      previewRows: preview.length, databaseWrites: 0,
    });
    write("relationship-details", { ...provenance, details });
    write("relationship-preview", document);
    console.log(JSON.stringify({ records: now.evidence.total, characters, warriors, summary, previewRows: preview.length, databaseWrites: 0 }));
    return;
  }

  const previous = inspectExport(baseline!, revision);
  const comparison = compareExports(previous, now);
  const drafts = compareDrafts(previous, now);
  const write = writer(out!);
  const batches = drafts.map(({ stage, rows, transitions, draft }) => {
    if (draft) write(stage, draft);
    return { stage, rows, transitions, exported: !!draft };
  });
  write("audit", {
    schemaVersion: 1, revision, baseline: previous.evidence, current: now.evidence,
    ...comparison, batches, characters: now.review.characters, warriors: now.review.warriors,
    previousCounts: previous.qualification.counts, ...now.qualification,
  });
  console.log(JSON.stringify({ records: now.evidence.total, ranks: now.qualification.rows.length,
    drafts: batches.filter(batch => batch.exported).map(batch => batch.stage), databaseWrites: 0 }));
}

try
{
  main();
}
catch
{
  console.error("Qualification failed. Check the complete current export, commit SHA, the selected baseline or pinned relationship history, and the output directory or preview file.");
  process.exitCode = 1;
}
