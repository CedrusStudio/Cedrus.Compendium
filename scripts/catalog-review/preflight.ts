import { parseArgs } from "node:util";
import { verifySource } from "./verifySource";

try
{
  const path = { type: "string" } as const;
  const { values: { candidate, receipt, source, fresh } } = parseArgs({
    options: { candidate: path, receipt: path, source: path, fresh: path },
  });
  if (!candidate || !receipt || !source || !fresh) throw new Error("Missing arguments.");
  const result = verifySource(candidate, receipt, source, fresh);
  console.log(JSON.stringify(result));
  if (!result.matchesSource) process.exitCode = 1;
}
catch
{
  console.error("Preflight failed. Check --candidate, the pinned --receipt SHA-256, --source and a distinct later --fresh export.");
  process.exitCode = 1;
}
