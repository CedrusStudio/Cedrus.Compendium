import { parseArgs } from "node:util";
import { exportReview } from "./warrior-review/export";

try
{
  const { values, tokens } = parseArgs({
    options: { "from-backup": { type: "string" }, "source-revision": { type: "string" }, out: { type: "string" } },
    tokens: true,
  });
  if (tokens.length !== 3 || !values["from-backup"] || !values["source-revision"] || !values.out)
    throw new Error("Incomplete arguments");
  const result = exportReview(values["from-backup"], values["source-revision"], values.out);
  console.log(JSON.stringify(result, null, 2));
}
catch
{
  // Parsing failures may contain fragments of private input. Keep data out of logs.
  console.error("Offline review failed. Check --from-backup, --source-revision (40 hex), and --out (new directory outside input, existing parent). Verify the export and the five required collections.");
  process.exitCode = 1;
}
