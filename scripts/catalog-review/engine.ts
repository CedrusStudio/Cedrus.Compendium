import { writeFileSync } from "node:fs";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { COMBAT_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { outsideSources } from "../catalog-local/rehearse";
import { gatherEngineEvidence } from "./engineEvidence";
import { codeIdentity } from "./engineIdentity";
import { sha256 } from "./readMigration";

try
{
  const path = { type: "string" } as const;
  const { values: { candidate, receipt, source, out, preview } } = parseArgs({
    options: { candidate: path, receipt: path, source: path, out: path, preview: { type: "boolean", default: false } },
  });
  if (!candidate || !receipt || !source || !out) throw new Error("Missing arguments.");
  outsideSources(out, [candidate, source]);
  const code = codeIdentity();
  const report = gatherEngineEvidence(candidate, receipt, source, code, preview);
  if (!isDeepStrictEqual(code, codeIdentity())) throw new Error("Working source changed during engine verification.");
  const engine = { ...code, rulesVersion: COMBAT_RULES_VERSION };
  const qualifying = report.status === "PASS" && !preview;
  const bytes = Buffer.from(JSON.stringify({ engine, preview, qualifying, ...report }, null, 2) + "\n");
  writeFileSync(out, bytes, { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify({ status: report.status, preview, qualifying, ...report.coverage,
    evidenceHash: sha256(bytes), databaseWrites: 0 }));
  if (report.status !== "PASS") process.exitCode = 1;
}
catch (error)
{
  console.error("Engine evidence failed. Check --candidate, the pinned --receipt SHA-256, --source and a new --out file path.");
  if (error instanceof Error && !["ZodError", "SyntaxError"].includes(error.name) &&
      !("code" in error) && !("status" in error)) console.error(error.message);
  process.exitCode = 1;
}
