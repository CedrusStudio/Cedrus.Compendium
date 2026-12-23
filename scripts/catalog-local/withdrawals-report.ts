import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { z } from "zod";
import { canonicalJson, reviewedContentSchema, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import { readBackupSnapshot } from "@/infrastructure/data-quality/backupSnapshot";
import { maneuverProjection, readCatalogManeuver } from "./maneuvers";
import { reviewWithdrawal } from "./withdrawals";

function maneuvers(directory: string)
{
  const records = new Map<string, Record<string, unknown>>();
  let sha256 = "";
  readBackupSnapshot(directory, { exact: true, onCollection(model, rows, hash) {
    if (model !== "Maneuver") return;
    sha256 = hash;
    for (const row of rows)
    {
      if (typeof row.id !== "string" || records.has(row.id)) throw new Error("Invalid maneuver inventory.");
      records.set(row.id, row);
    }
  } });
  if (!sha256 || !records.size) throw new Error("Missing maneuver collection.");
  return { records, sha256 };
}

const reviewReceipt = z.object({
  inputSha256: z.string(),
  rows: z.array(z.object({
    id: z.string(), name: z.string(), grade: z.number(), expectedHash: z.string(),
    before: reviewedContentSchema, patch: z.record(z.string(), z.json()),
  })),
});

function verifyWithdrawals(original: string, rehearsal: string, receiptFile: string)
{
  const source = maneuvers(original);
  const derived = maneuvers(rehearsal);
  const receipt = reviewReceipt.parse(JSON.parse(readFileSync(receiptFile, "utf8")));
  const receipts = new Map(receipt.rows.map(row => [row.id, row]));
  if (receipt.inputSha256 !== source.sha256 || receipt.rows.length !== receipts.size ||
    source.records.size !== derived.records.size || source.records.size !== receipts.size)
    throw new Error("The withdrawal inputs do not share an inventory.");

  const rows = [...source.records].flatMap(([id, before]) => {
    const row = derived.records.get(id);
    const previousReview = receipts.get(id);
    if (!row || !previousReview || row.name !== before.name || row.grade !== before.grade ||
      previousReview.name !== before.name || previousReview.grade !== before.grade)
      throw new Error("The withdrawal inputs do not share exact identities.");
    const withdrawn = before.simulatable === true && row.simulatable === false;
    if (withdrawn !== (previousReview.before.simulatable === true && previousReview.patch.simulatable === false))
      throw new Error("A withdrawal differs from the original rehearsal receipt.");
    if (!withdrawn) return [];

    const originalContent = reviewSnapshot(before);
    const rehearsalContent = reviewSnapshot(row);
    if (previousReview.expectedHash !== originalContent.hash ||
      canonicalJson(previousReview.before) !== canonicalJson(originalContent.content) ||
      reviewSnapshot({ ...before, ...previousReview.patch }).hash !== rehearsalContent.hash)
      throw new Error("A withdrawal differs from the original rehearsal receipt.");

    const qualification = reviewWithdrawal(before, row);
    const after = { ...row, ...qualification.patch };
    const proposal = reviewSnapshot(after);
    const beforeDuel = maneuverProjection(readCatalogManeuver(before).definition);
    const candidateDuel = maneuverProjection(readCatalogManeuver(after).definition);
    if (canonicalJson(proposal.context) !== canonicalJson(rehearsalContent.context) ||
      (qualification.category !== "supported" && (!candidateDuel.unsupported || candidateDuel.effects.length)))
      throw new Error("A proposal changes context or exposes a manual effect.");

    return [{
      id, name: before.name, grade: before.grade, original: originalContent.content,
      originalHash: originalContent.hash, rehearsal: rehearsalContent.content,
      rehearsalHash: rehearsalContent.hash, beforeDuel, ...qualification, proposalHash: proposal.hash, candidateDuel,
    }];
  });
  if (rows.length !== 58) throw new Error("Expected the 58 withdrawn ranks.");

  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.category] = (counts[row.category] ?? 0) + 1;
  return { inputSha256: source.sha256, rehearsalSha256: derived.sha256, summary: { reviewed: rows.length, counts }, rows };
}

try
{
  const { values } = parseArgs({ options: {
    "from-backup": { type: "string" }, rehearsal: { type: "string" },
    receipt: { type: "string" }, out: { type: "string" },
  } });
  const { "from-backup": original, rehearsal, receipt, out } = values;
  if (!original || !rehearsal || !receipt || !out) throw new Error("Missing parameters.");

  const path = resolve(out);
  const target = join(realpathSync(dirname(path)), basename(path));
  for (const directory of [original, rehearsal])
  {
    const localPath = relative(realpathSync(directory), target);
    if (localPath !== ".." && !localPath.startsWith(".." + sep) && !isAbsolute(localPath))
      throw new Error("Keep the report outside the source and rehearsal.");
  }
  const report = verifyWithdrawals(original, rehearsal, receipt);
  writeFileSync(target, JSON.stringify(report, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify(report.summary));
}
catch
{
  // Export rows and parser errors may contain private values.
  console.error("Could not verify the withdrawals. Check --from-backup, --rehearsal, --receipt and the new private --out file.");
  process.exitCode = 1;
}
