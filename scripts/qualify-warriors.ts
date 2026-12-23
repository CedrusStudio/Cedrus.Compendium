import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { compareExports, inspectExport } from "./warrior-review/audit";
import { compareDrafts } from "./warrior-review/drafts";

try
{
  const { values, tokens } = parseArgs({ tokens: true, options: {
    baseline: { type: "string" }, current: { type: "string" },
    "source-revision": { type: "string" }, out: { type: "string" },
  } });
  const revision = values["source-revision"];
  if (!revision || !/^[0-9a-f]{40}$/.test(revision) || !values.baseline || !values.current ||
      !values.out || tokens.length !== 4) throw new Error("Invalid arguments.");
  const target = resolve(values.out);
  const out = join(realpathSync(dirname(target)), basename(target));
  const baseline = realpathSync(values.baseline);
  const current = realpathSync(values.current);
  if (baseline === current || [baseline, current].some(root => {
    const path = relative(root, out);
    return path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
  })) throw new Error("Select separate input and output directories.");

  const previous = inspectExport(baseline, revision);
  const now = inspectExport(current, revision);
  const comparison = compareExports(previous, now);
  const drafts = compareDrafts(previous, now);
  mkdirSync(out, { mode: 0o700 });
  const write = (name: string, value: unknown) =>
    writeFileSync(join(out, name + ".json"), JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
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
catch
{
  console.error("Qualification failed. Check the original W1 export, complete current export, commit SHA and new output directory.");
  process.exitCode = 1;
}
