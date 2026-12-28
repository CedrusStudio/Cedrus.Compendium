import { parseArgs } from "node:util";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { revision } from "../warrior-balance/revision";
import { contentHash, prepareDataChangeSet, DataChangeBlockedError, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { inspect, outsideSources, rehearse } from "./rehearse";
import type { RecordData } from "./drafts";
import { reviewCatalogManeuver } from "./maneuvers";
import { reviewWithdrawal } from "./withdrawals";
import { triageManeuver } from "./triage";
import { readPerkEffects, verifyPerkEffectCards, writePerkEffects } from "./perkEffects";
import { checkWarriors } from "./checkWarriors";
import { m7UnresolvedCounts, unresolvedAssignments } from "../catalog-review/m7Scope";
import { planMembership } from "./membership";

function save(file: string, value: unknown)
{
  const bytes = JSON.stringify(value, null, 2);
  writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
  return createHash("sha256").update(bytes).digest("hex");
}

function qualifyRanks(original: RecordData[], previous: RecordData[])
{
  const index = new Map(previous.map(row => [row.id, row]));
  if (index.size !== previous.length || index.size !== original.length) throw new Error("Baseline roster changed.");
  const patches = new Map<string, RecordData>();
  const decisions: Array<{
    id: unknown; name: unknown; grade: unknown; group: string; category: string; reason: string;
    patch: RecordData; sourceHash: string; expectedHash: string;
  }> = [];
  for (const before of original)
  {
    const row = index.get(before.id);
    const baseline = reviewCatalogManeuver(before);
    if (!row || reviewSnapshot(row).hash !== reviewSnapshot({ ...before, ...baseline.patch }).hash)
      throw new Error("Rehearsal no longer matches the original rank.");
    const withdrawn = before.simulatable === true && row.simulatable === false;
    if (!withdrawn && baseline.support !== "unassessed") continue;
    const { category, reason, patch } = withdrawn ? reviewWithdrawal(before, row) : triageManeuver(row);
    if (category === "outside-review" || !category || !reason.trim() ||
        Object.keys(patch).some(key => !["description", "effects", "simulatable", "unsupportedReason"].includes(key)))
      throw new Error("Unqualified rank or invalid patch.");
    const final = { ...row, ...patch };
    if ((category === "supported") !== (final.simulatable === true) ||
        (final.simulatable !== true && Array.isArray(final.effects) && final.effects.length))
      throw new Error("Incomplete mechanic in a qualification patch.");
    if (Object.keys(patch).length) patches.set(String(row.id), patch);
    decisions.push({ id: row.id, name: row.name, grade: row.grade, group: withdrawn ? "withdrawn" : "unassessed",
      category, reason, patch, sourceHash: reviewSnapshot(before).hash, expectedHash: reviewSnapshot(final).hash });
  }
  const counts = (group: string) => {
    const items = decisions.filter(row => row.group === group);
    return { total: items.length, byCategory: Object.fromEntries([...new Set(items.map(item => item.category))]
      .sort().map(key => [key, items.filter(item => item.category === key).length])) };
  };
  return { patches, decisions, withdrawn: counts("withdrawn"), unassessed: counts("unassessed") };
}

async function run()
{
  const { values } = parseArgs({ options: {
    input: { type: "string" }, history: { type: "string", multiple: true },
    previous: { type: "string" }, out: { type: "string" },
  } });
  const { input, history, previous, out } = values;
  if (!input || !history?.length || !previous || !out) throw new Error("Expected --input, --history, --previous and --out.");
  const engine = revision();
  outsideSources(out, [input, ...history, previous]);
  loadPlugins();
  const prior = join(previous, "rehearsal");
  const receipt = JSON.parse(readFileSync(join(previous, "complete.json"), "utf8"));
  const original = inspect(input);
  const old = inspect(prior);
  if (!isDeepStrictEqual(original.hashes, receipt.original) || !isDeepStrictEqual(old.hashes, receipt.rehearsal) ||
      original.manifest.createdAt !== receipt.source.exportCreatedAt || !receipt.rollbackChecked ||
      typeof receipt.source.sourceRevision !== "string" || !/^[a-f0-9]{40}$/u.test(receipt.source.sourceRevision))
    throw new Error("Input differs from the verified rehearsal.");
  const cwd = fileURLToPath(new URL("../../", import.meta.url));
  execFileSync("git", ["--no-lazy-fetch", "cat-file", "-e", receipt.source.sourceRevision + "^{commit}"], { cwd, windowsHide: true });
  const review = qualifyRanks(original.data.get("Maneuver")!, old.data.get("Maneuver")!);
  const links = planMembership(input, history);
  mkdirSync(out, { mode: 0o700 });
  const catalog = join(out, "catalog");
  const results = rehearse(input, history, catalog, receipt.source.sourceRevision, engine, revision, review.patches);
  const target = join(catalog, "rehearsal");
  const after = inspect(target);
  const ranks = new Map(after.data.get("Maneuver")!.map(row => [row.id, reviewSnapshot(row).hash]));
  if (review.decisions.some(item => ranks.get(item.id) !== item.expectedHash)) throw new Error("Stored rank mismatch.");
  for (const [model, hash] of Object.entries(old.hashes))
    if (model !== "Maneuver" && after.hashes[model] !== hash) throw new Error("Unexpected changes outside the qualified set.");
  const pending = join(catalog, "pending");
  const batches = readdirSync(pending).sort().map(name => {
    const value = JSON.parse(readFileSync(join(pending, name), "utf8"));
    try { prepareDataChangeSet(value); }
    catch (error)
    {
      if (error instanceof DataChangeBlockedError) return { name, hash: contentHash(value), rows: value.rows.length };
      throw error;
    }
    throw new Error("Expected pending review.");
  });
  const plan = { direction: "apply", planHash: links.batchHash, approval: "pending",
    changes: links.rows.length, before: links.batch.before, after: links.batch.after,
    contentOrder: batches, rollbackOrder: batches.map(item => item.name).reverse() };
  const membershipRows = JSON.parse(readFileSync(join(catalog, "journal.json"), "utf8"))
    .filter((entry: { after: RecordData }) => Object.keys(entry.after).some(key => key.endsWith("Ids")));
  if (contentHash(links.rows) !== contentHash(membershipRows)) throw new Error("Link journal differs from reviewed plan.");
  const perkFile = join(out, "perk-effects.json");
  const { sha256 } = await writePerkEffects(target, perkFile);
  const perks = await verifyPerkEffectCards(target, await readPerkEffects(perkFile, target, sha256));
  const missing = unresolvedAssignments(after.data);
  const known = missing.length ? m7UnresolvedCounts(after.data) : new Map<string, number>();
  const observed = perks.cards.flatMap(card => card.unknownIds.map(id => [card.id, "perksIds", id]));
  const expected = missing.filter(([, field]) => field === "perksIds");
  if (perks.summary.duplicateIds || contentHash(observed.sort()) !== contentHash(expected))
    throw new Error("Unexpected perk references.");
  const warriors = checkWarriors(prior, target, after.hashes, known);
  const evidence = {
    maneuvers: save(join(out, "maneuvers.json"), review.decisions),
    migration: save(join(out, "migration.json"), plan), perkEffects: sha256,
    perkCards: save(join(out, "perk-cards.json"), perks),
    warriorChecks: save(join(out, "warriors.json"), warriors),
  };
  for (const [dir, hashes] of [[input, original.hashes], [prior, old.hashes], [target, after.hashes]] as const)
    if (!isDeepStrictEqual(inspect(dir).hashes, hashes)) throw new Error("Data changed during qualification.");
  if (revision() !== engine) throw new Error("Checkout changed during qualification.");
  const summary = { revision: engine, withdrawn: review.withdrawn, unassessed: review.unassessed,
    perks: perks.summary, warriors: warriors.summary, catalog: results, evidence, approval: "pending", databaseWrites: 0 };
  save(join(out, "complete.json"), summary);
  console.log(JSON.stringify(summary, null, 2));
}

run().catch(error => {
  console.error(error instanceof Error && error.name === "Error" ? error.message : "Qualification failed. Check source, schema and output directory.");
  process.exitCode = 1;
});
