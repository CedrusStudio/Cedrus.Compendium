import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { readBackupSnapshot, backupManifestFile } from "@/infrastructure/data-quality/backupSnapshot";
import { canonicalJson, contentCollections, contentHash, type DataChangeSet } from "@/domain/data-quality/dataChangeSet";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { checkMembershipChange, contentDrafts, type Change, type RecordData } from "./drafts";
import { linkPlan } from "./links";

type Evidence = Record<string, string>;
type Journal = { model: string; id: string; before: RecordData; after: RecordData };

export function outsideSources(out: string, inputs: string[])
{
  const path = resolve(out);
  const parent = realpathSync(dirname(path));
  for (const dir of inputs)
  {
    const rel = relative(realpathSync(dir), parent);
    if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep))
      throw new Error("The new output must be outside every source.");
  }
}

export function inspect(directory: string)
{
  const hashes: Evidence = {};
  const data = new Map<string, RecordData[]>();
  const manifest = readBackupSnapshot(directory, { exact: true, onCollection(model, rows, hash) {
    hashes[model] = hash;
    data.set(model, rows);
  } });
  hashes._manifest = createHash("sha256").update(readFileSync(join(directory, backupManifestFile))).digest("hex");
  return { hashes, data, manifest };
}

/** The journal never includes the unrestricted character record or its access fields. */
export function project(data: Map<string, RecordData[]>, changes: Change[]): Journal[]
{
  const indexes = new Map<string, Map<unknown, RecordData>>();
  const journal: Journal[] = [];
  const touched = new Set<string>();
  for (const { model, id, patch } of changes)
  {
    let index = indexes.get(model);
    if (!index)
    {
      const rows = data.get(model);
      if (!rows) throw new Error("Unknown model.");
      index = new Map(rows.map(row => [row.id, row]));
      if (index.size !== rows.length) throw new Error("Repeated source identifier.");
      indexes.set(model, index);
    }
    const row = index.get(id);
    if (!row) throw new Error("Missing target row.");
    const before: RecordData = {};
    const after: RecordData = {};
    for (const [field, value] of Object.entries(patch))
    {
      const key = model + "/" + id + "/" + field;
      if (!Object.hasOwn(row, field) || touched.has(key)) throw new Error("Missing or repeated patch field.");
      touched.add(key);
      if (canonicalJson(value) === canonicalJson(row[field])) continue;
      before[field] = row[field];
      after[field] = value;
      row[field] = value;
    }
    if (Object.keys(after).length) journal.push({ model, id, before, after });
  }
  return journal;
}

const json = (value: unknown) => JSON.stringify(value, null, 2);
const save = (path: string, value: string | Buffer) => writeFileSync(path, value, { flag: "wx", mode: 0o600 });

export function rehearse(
  input: string, history: string[], out: string, sourceRevision: string, engineRevision: string, revision: () => string,
  reviewedManeuvers?: ReadonlyMap<string, RecordData>,
)
{
  if (![sourceRevision, engineRevision].every(value => /^[0-9a-f]{40}$/u.test(value)))
    throw new Error("Both revisions must be full commit IDs.");
  outsideSources(out, [input, ...history]);
  loadPlugins();
  const original = inspect(input);
  const source = { exportCreatedAt: original.manifest.createdAt, sourceRevision };
  const batches: DataChangeSet[] = [];
  const content = contentCollections.map(model => {
    const records = original.data.get(model)!;
    const proposals = contentDrafts(model, records, source, engineRevision, reviewedManeuvers);
    batches.push(...proposals);
    const rows = proposals.flatMap(set => set.rows);
    return {
      model, rows: records.length, changed: rows.length, descriptions: rows.filter(row => row.proposed.description !== undefined).length,
      mappings: rows.filter(row => row.changeKind === "mapping" && row.proposed.simulatable).length,
      manual: rows.filter(row => row.proposed.simulatable === false).length,
    };
  });
  const links = linkPlan(input, history);
  const changes = batches.flatMap(batch => batch.rows.map(row => ({
    model: row.collection, id: row.id, patch: row.proposed,
  })));
  const contentJournal = project(original.data, changes);
  const linkJournal = project(original.data, links.changes);
  linkJournal.forEach(checkMembershipChange);
  const journal = [...contentJournal, ...linkJournal];
  const changed = new Set(journal.map(entry => entry.model));
  const snapshot = join(out, "rehearsal");
  const reviews = join(out, "pending");
  mkdirSync(out, { mode: 0o700 });
  mkdirSync(snapshot, { mode: 0o700 });
  mkdirSync(reviews, { mode: 0o700 });
  for (const { model } of original.manifest.collections)
  {
    const file = model + ".json";
    save(join(snapshot, file), changed.has(model) ? json(original.data.get(model)) : readFileSync(join(input, file)));
  }
  save(join(snapshot, backupManifestFile), readFileSync(join(input, backupManifestFile)));
  for (const [index, batch] of batches.entries())
    save(join(reviews, String(index + 1).padStart(3, "0") + "-" + batch.rows[0].collection + ".json"), json(batch));
  save(join(out, "relationships.json"), json(links.report));
  save(join(out, "journal.json"), json(journal));

  const copy = inspect(snapshot);
  for (const [model, records] of original.data)
    if (contentHash(copy.data.get(model)) !== contentHash(records)) throw new Error("Different persisted model: " + model);
  if (linkPlan(snapshot, history).changes.length) throw new Error("Links require a second pass.");
  // Undo on an in-memory copy, including membership order. The original is never a write target.
  project(copy.data, journal.map(({ model, id, before }) => ({ model, id, patch: before })));
  const reread = inspect(input);
  if (canonicalJson(reread.hashes) !== canonicalJson(original.hashes)) throw new Error("Original export changed.");
  for (const [model, records] of reread.data)
    if (contentHash(copy.data.get(model)) !== contentHash(records)) throw new Error("Rollback mismatch: " + model);
  if (revision() !== engineRevision) throw new Error("Engine revision changed during rehearsal.");
  const summary = { content, pendingBatches: batches.length, relationshipRows: links.changes.length,
    changedModels: [...changed], rollbackChecked: true, databaseWrites: 0 };
  save(join(out, "complete.json"), json({ source, engineRevision, original: original.hashes, rehearsal: copy.hashes, ...summary }));
  return summary;
}
