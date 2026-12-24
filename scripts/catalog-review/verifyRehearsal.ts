import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { inspect } from "../catalog-local/rehearse";
import { verifyCandidateCopies } from "./verifyCandidateCopies";

const hash = z.string().regex(/^[0-9a-f]{64}$/u);
const receiptSchema = z.object({
  approval: z.literal("pending"), databaseWrites: z.literal(0), rollbackChecked: z.literal(true),
  code: z.object({ revision: z.string().regex(/^[0-9a-f]{40}$/u), dirty: z.literal(false) }),
  consolidated: z.object({ contentRows: z.int().positive(), linkRows: z.int().positive() }),
  evidence: z.object({ contentJournalHash: hash }),
});
const fields = z.record(z.string(), z.json());
const journalSchema = z.array(z.strictObject({
  model: z.string().min(1), id: z.string().min(1), before: fields, after: fields,
}));

/** Read-only, with one observed export per phase. Local access aliases must remain stable. */
function verify()
{
  const path = { type: "string" } as const;
  const { values } = parseArgs({ options: {
    candidate: path, baseline: path, applied: path, rollback: path, restored: path,
  } });
  const { candidate, baseline, applied, rollback, restored } = values;
  if (!candidate || !baseline || !applied || !rollback || !restored)
    throw new Error("Provide the candidate and four complete rehearsal snapshots.");
  const directories = [baseline, applied, rollback, restored].map(dir => realpathSync(dir));
  if (new Set(directories).size !== directories.length) throw new Error("Use distinct observed exports.");
  const receipt = receiptSchema.parse(JSON.parse(readFileSync(join(candidate, "complete.json"), "utf8")));
  const bytes = readFileSync(join(candidate, "catalog", "journal.json"));
  if (createHash("sha256").update(bytes).digest("hex") !== receipt.evidence.contentJournalHash)
    throw new Error("Unexpected candidate journal.");
  const journal = journalSchema.parse(JSON.parse(bytes.toString("utf8")));
  const { contentRows, linkRows } = receipt.consolidated;
  if (journal.length !== contentRows + linkRows)
    throw new Error("Incomplete candidate journal.");
  const result = verifyCandidateCopies(
    inspect(baseline).data, inspect(applied).data, inspect(rollback).data, inspect(restored).data, journal,
  );
  console.log(JSON.stringify({ revision: receipt.code.revision, ...result, databaseWrites: 0 }));
}

try { verify(); }
catch
{
  console.error("Rehearsal comparison failed. Verify the clean candidate receipt, journal and four distinct phase exports.");
  process.exitCode = 1;
}
