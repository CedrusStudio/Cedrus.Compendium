import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";
import { canonicalJson, contentHash, dataChangeSetSchema, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { w9WarriorManeuverReviews, w10WarriorManeuverReviews, w12WarriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";
import { shortOncePerFightDescription } from "@/domain/combat-lab/engine/warriorManeuverDescriptions";
import { profileRanks, priorityRanks } from "@/domain/combat-lab/engine/profileRanks";
import { backupManifestFile } from "@/infrastructure/data-quality/backupSnapshot";
import { checkWarriors } from "../catalog-local/checkWarriors";
import { inspect, outsideSources } from "../catalog-local/rehearse";
import { buildCandidate, reviewDescriptions, reviewDuelRules, reviewTiming, sameCatalog, verifyEarlierPlan, type NamedBatch } from "./guardedPlan";
import { auditDescriptions } from "./descriptionAudit";
import { reviewM6Wording } from "./reviewM6Wording";
import { planMembership } from "../catalog-local/membership";
import { linkPlan } from "../catalog-local/links";
import { scopeCandidate } from "./m7Scope";
import { triageRemaining } from "./triage";

const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const revision = z.string().regex(/^[a-f0-9]{40}$/u);
const model = z.string().regex(/^[A-Z][A-Za-z0-9]*$/u);
const filename = z.string().regex(/^\d{3}-(Maneuver|Stance|State|Perk)\.json$/u);
const hashes = z.record(z.string(), digest);
const source = z.object({ exportCreatedAt: z.iso.datetime(), sourceRevision: revision });
const reviewedReceipt = z.object({
  revision, approval: z.literal("pending"), databaseWrites: z.literal(0),
  evidence: z.object({ migration: digest, maneuvers: digest }),
});
const catalogReceipt = z.object({
  source, engineRevision: revision, original: hashes, rehearsal: hashes,
  rollbackChecked: z.literal(true), databaseWrites: z.literal(0),
});
const migrationSchema = z.object({
  direction: z.literal("apply"), approval: z.literal("pending"),
  planHash: digest, before: digest, after: digest, changes: z.int().positive(),
  contentOrder: z.array(z.object({ name: filename, hash: digest, rows: z.int().positive() })),
  rollbackOrder: z.array(filename),
});
const journalSchema = z.array(z.object({
  model, id: z.ulid(), before: z.record(z.string(), z.json()), after: z.record(z.string(), z.json()),
}));
const decisionsSchema = z.array(z.object({
  id: z.ulid(), name: z.string().min(1), grade: z.int(), category: z.string(), sourceHash: digest, expectedHash: digest,
}));
const repo = fileURLToPath(new URL("../../", import.meta.url));
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const equal = (first: unknown, second: unknown) => canonicalJson(first) === canonicalJson(second);

function readBytes(file: string)
{
  if (!lstatSync(file).isFile()) throw new Error("Review inputs must be regular files.");
  return readFileSync(file);
}

function readJson(file: string, expected?: string): unknown
{
  const bytes = readBytes(file);
  if (expected !== undefined && sha256(bytes) !== expected) throw new Error("Review evidence hash differs.");
  return JSON.parse(bytes.toString("utf8"));
}

function save(file: string, bytes: Buffer)
{
  writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
  return sha256(bytes);
}

function saveJson(file: string, data: unknown)
{
  return save(file, Buffer.from(JSON.stringify(data, null, 2)));
}

function git(...args: string[])
{
  return execFileSync("git", args, { cwd: repo, windowsHide: true, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
}

/** A draft can be rehearsed before commit. Bind evidence to current code bytes as well as HEAD. */
function codeIdentity()
{
  const scope = ["src", "scripts", "package.json", "package-lock.json", "prisma/schema.prisma"];
  const files = git("ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...scope).split("\0").filter(Boolean);
  return {
    revision: revision.parse(git("rev-parse", "HEAD").trim()),
    sourceHash: contentHash([...new Set(files)].sort().map(file => {
      const path = join(repo, file);
      return [file, lstatSync(path, { throwIfNoEntry: false })?.isFile() ? sha256(readBytes(path)) : null];
    })),
    dirty: git("status", "--porcelain", "--untracked-files=all", "--", ...scope).length > 0,
    node: process.version,
  };
}

function readBatches(path: string, order: z.infer<typeof migrationSchema>["contentOrder"]): NamedBatch[]
{
  const names = order.map(item => item.name);
  if (new Set(names).size !== names.length || !equal(readdirSync(path).sort(), [...names].sort()))
    throw new Error("Guarded content file set differs from the verified order.");
  return order.map(item => {
    const batch = dataChangeSetSchema.parse(readJson(join(path, item.name)));
    if (contentHash(batch) !== item.hash || batch.rows.length !== item.rows)
      throw new Error("Guarded batch hash or row count differs.");
    return { ...item, batch };
  });
}

function writeBatches(path: string, batches: readonly NamedBatch[])
{
  mkdirSync(path, { mode: 0o700 });
  const retained = [];
  for (const { name, batch, hash, rows } of batches)
  {
    const file = join(path, name);
    saveJson(file, batch);
    if (contentHash(dataChangeSetSchema.parse(readJson(file))) !== hash) throw new Error("Written guarded batch differs.");
    retained.push({ name, hash, rows });
  }
  return retained;
}

function readQualification(input: string, qualified: string)
{
  const catalog = join(qualified, "catalog");
  const rehearsal = join(catalog, "rehearsal");
  const qualification = reviewedReceipt.parse(readJson(join(qualified, "complete.json"),
    "e2e50fdba158028de23f8fde2a76277e6211423d30815adca7423161f4c1d96a"));
  const receipt = catalogReceipt.parse(readJson(join(catalog, "complete.json"),
    "34b8924374409326a15383e5b7755024012fa4104bc3f64379879f0c0c892538"));
  const original = inspect(input);
  const local = inspect(rehearsal);
  if (receipt.engineRevision !== qualification.revision ||
      original.manifest.createdAt !== receipt.source.exportCreatedAt || !equal(original.hashes, receipt.original)
      || !equal(local.hashes, receipt.rehearsal))
    throw new Error("Original export or qualified catalog differs from the verified receipts.");
  for (const commit of [receipt.source.sourceRevision, receipt.engineRevision])
    git("--no-lazy-fetch", "cat-file", "-e", commit + "^{commit}");

  const migration = migrationSchema.parse(readJson(join(qualified, "migration.json"), qualification.evidence.migration));
  if (!equal(migration.rollbackOrder, migration.contentOrder.map(item => item.name).reverse()))
    throw new Error("Existing migration rollback order differs.");
  const priorBatches = readBatches(join(catalog, "pending"), migration.contentOrder);
  const priorJournal = journalSchema.parse(readJson(join(catalog, "journal.json")));
  const { membership } = verifyEarlierPlan(original.data, local.data, priorJournal, priorBatches, migration, receipt.source);
  const { _manifest, ...collectionHashes } = original.hashes;
  const linkSource = { manifestHash: _manifest, createdAt: original.manifest.createdAt, collectionHashes };
  const expectedPlan = { format: "catalog-links-1", source: linkSource, before: migration.before, after: migration.after, changes: membership };
  if (contentHash(expectedPlan) !== migration.planHash) throw new Error("Previous guarded link plan hash differs.");

  const decisions = decisionsSchema.parse(readJson(join(qualified, "maneuvers.json"), qualification.evidence.maneuvers));
  const before = new Map(original.data.get("Maneuver")!.map(row => [row.id, row]));
  const after = new Map(local.data.get("Maneuver")!.map(row => [row.id, row]));
  if (new Set(decisions.map(row => row.id)).size !== decisions.length ||
      decisions.some(item => {
        const first = before.get(item.id);
        const second = after.get(item.id);
        return !first || !second || item.name !== second.name || item.grade !== second.grade
          || reviewSnapshot(first).hash !== item.sourceHash || reviewSnapshot(second).hash !== item.expectedHash;
      }))
    throw new Error("Qualification rank evidence differs from the verified catalog.");
  return { original, local, receipt, qualification, rehearsal, catalog, migration, priorBatches, membership, decisions };
}

function run()
{
  const { values } = parseArgs({ options: {
    history: { type: "string", multiple: true },
    source: { type: "string" }, qualified: { type: "string" }, out: { type: "string" },
  } });
  const { source: input, qualified, out, history } = values;
  if (!input || !qualified || !out || history?.length !== 2)
    throw new Error("Expected --source, --qualified, --out and both --history exports.");
  outsideSources(out, [input, qualified, ...history]);
  const code = codeIdentity();
  loadPlugins();
  const prior = readQualification(input, qualified);
  const { original, local, receipt, qualification, migration } = prior;
  if (profileRanks.length !== 42 || priorityRanks.length !== 4)
    throw new Error("The reviewed profile inventories have changed.");
  const wave = reviewDescriptions(original.data, local.data, profileRanks);
  const priorities = reviewDescriptions(original.data, local.data, priorityRanks);
  const older = [...w9WarriorManeuverReviews, ...w10WarriorManeuverReviews, ...w12WarriorManeuverReviews]
    .filter(rank => rank.rule === "tailTuck" || shortOncePerFightDescription(rank.rule, rank.grade));
  const descriptions = [...wave, ...priorities, ...reviewDescriptions(original.data, local.data, older)];
  const shortened = descriptions.filter(row => shortOncePerFightDescription(row.marker, row.grade));
  if (older.length !== 14 || shortened.length !== 15) throw new Error("Once-per-fight inventory changed.");
  const triage = triageRemaining(local.data.get("Character")!, prior.decisions,
    new Set(wave.map(row => row.id)), new Set(priorities.map(row => row.id)));
  if (triage.warriors !== 54 || triage.summary.ranks !== 66 || triage.summary.families !== 46 ||
      triage.summary.assignments !== 103 || triage.summary.cards !== 30 || triage.summary.projected !== 2)
    throw new Error("Warrior triage denominator differs from the verified study.");
  const rules = reviewDuelRules(original.data, local.data);
  if (rules.length !== 4) throw new Error("Unexpected M2 rank count.");
  const timings = reviewTiming(original.data, local.data);
  const wording = reviewM6Wording(original.data, local.data);
  const comparison = buildCandidate(original.data, local.data, descriptions, prior.priorBatches, prior.membership,
    migration, receipt.source, code.revision, qualification.revision, rules, timings, wording);

  const catalog = join(out, "catalog");
  const rehearsal = join(catalog, "rehearsal");
  const links = planMembership(input, history);
  const oldReport = z.object({ additionalHistory: z.array(z.object({ hashes })) })
    .parse(readJson(join(prior.catalog, "relationships.json"), "955d9df522f8e4b8eb87b30a226fd3ae98a159f7a8b83f4529e49e4414bff52f"));
  if (!equal(oldReport.additionalHistory.map(item => item.hashes), links.report.additionalHistory.map(item => item.hashes)))
    throw new Error("Link history differs from the verified exports.");
  const result = scopeCandidate(original.data, comparison.pending, links, receipt.source, code.revision);
  for (const path of [out, catalog, rehearsal]) mkdirSync(path, { mode: 0o700 });
  const descriptionsHash = saveJson(join(out, "diff.json"), descriptions);
  const rulesHash = saveJson(join(out, "duel-rules.json"), rules);
  const timingHash = saveJson(join(out, "timing.json"), timings);
  const wordingHash = saveJson(join(out, "wording.json"), wording);
  const candidate = auditDescriptions(result.full);
  if (candidate.some(report => report.headers || report.once || report.conflicts || report.repeats))
    throw new Error("Review repeated or conflicting metadata before completing this candidate.");
  const auditHash = saveJson(join(out, "description-audit.json"), {
    original: auditDescriptions(original.data), candidate,
  });
  const triageHash = saveJson(join(out, "triage.json"), triage);
  const contentOrder = writeBatches(join(catalog, "pending"), result.pending);
  const exclusionsHash = saveJson(join(out, "excluded.json"), result.excluded);
  const contentJournalHash = saveJson(join(catalog, "journal.json"), result.journal);
  const relationshipHash = saveJson(join(catalog, "relationships.json"), links.report);
  const migrationHash = saveJson(join(out, "migration.json"), {
    ...result.migration, contentOrder, rollbackOrder: contentOrder.map(item => item.name).reverse(),
  });
  const changedModels = new Set(result.journal.map(row => row.model));
  for (const { model } of local.manifest.collections)
  {
    const file = model + ".json";
    save(join(rehearsal, file), changedModels.has(model) ? Buffer.from(JSON.stringify(result.full.get(model), null, 2))
      : readBytes(join(input, file)));
  }
  save(join(rehearsal, backupManifestFile), readBytes(join(input, backupManifestFile)));
  const copy = inspect(rehearsal);
  sameCatalog(copy.data, result.full);
  for (const [collection, hash] of Object.entries(original.hashes))
    if (!changedModels.has(collection) && copy.hashes[collection] !== hash)
      throw new Error("The review changed bytes outside the reviewed collections.");
  const reviewed = [...descriptions, ...rules, ...timings].map(row => ({ ...row, model: "Maneuver" }));
  for (const row of [...reviewed, ...wording])
  {
    const written = copy.data.get(row.model)?.find(item => item.id === row.id);
    if (!written || reviewSnapshot(written).hash !== row.proposedHash)
      throw new Error("Written rank differs from reviewed proposal.");
  }
  if (linkPlan(rehearsal, history).changes.length) throw new Error("M7 links require a second pass.");
  const warriors = checkWarriors(input, rehearsal, copy.hashes, result.unresolved);
  if (warriors.summary.warriors !== triage.warriors || warriors.summary.cardsWithLosses !== 0)
    throw new Error("Warrior cohort or available maneuver coverage regressed.");
  const warriorsHash = saveJson(join(out, "warriors.json"), warriors);
  if (!equal(inspect(input).hashes, original.hashes) || !equal(inspect(prior.rehearsal).hashes, local.hashes))
    throw new Error("Input export changed during review.");
  if (!equal(codeIdentity(), code)) throw new Error("Working source changed during review. Use a fresh output directory.");

  const catalogHash = saveJson(join(catalog, "complete.json"), {
    source: receipt.source, engineRevision: code.revision, original: original.hashes, rehearsal: copy.hashes,
    pendingBatches: result.pending.length, relationshipRows: links.rows.length, rollbackChecked: true, databaseWrites: 0,
  });
  const complete = {
    code, qualifiedRevision: qualification.revision, approval: "pending", databaseWrites: 0,
    profileRanks: wave.length, priorityRanks: priorities.length, duelRules: rules.length,
    shortened: shortened.length,
    changedActions: result.journal.filter(row => "castTime" in row.after).length,
    changedDescriptions: result.journal.filter(row => "description" in row.after).length,
    triage: { warriors: triage.warriors, ...triage.summary }, warriorCheck: warriors.summary,
    consolidated: { batches: contentOrder.length, contentRows: contentOrder.reduce((sum, item) => sum + item.rows, 0), linkRows: links.rows.length },
    deferredEditorial: result.excluded.length,
    linkGraph: { before: links.batch.before, afterLinks: links.batch.after, planHash: links.batchHash },
    evidence: { descriptionsHash, rulesHash, timingHash, wordingHash, auditHash, warriorsHash, triageHash, contentJournalHash, exclusionsHash, relationshipHash, migrationHash, catalogHash },
    rollbackChecked: true,
  };
  saveJson(join(out, "complete.json"), complete);
  console.log(JSON.stringify(complete, null, 2));
}

try { run(); }
catch (error)
{
  console.error(error instanceof Error && error.name === "Error" ? error.message : "Review failed. Check the source, verified receipts and destination.");
  process.exitCode = 1;
}
