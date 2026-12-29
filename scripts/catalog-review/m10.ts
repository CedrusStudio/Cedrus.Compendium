import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { outsideSources } from "../catalog-local/rehearse";
import { codeIdentity } from "./engineIdentity";
import { auditAfterM10 } from "./m10Audit";
import { m10Candidate } from "./m10Scope";

const { values: { source, out, audit } } = parseArgs({
  options: { source: { type: "string" }, out: { type: "string" }, audit: { type: "boolean" } },
});
if (audit)
{
  if (!source || out) throw new Error("Audit requires --source only.");
  const findings = auditAfterM10(source);
  console.log(findings);
  if (Object.values(findings).some(value => value > 0)) process.exitCode = 1;
}
else
{
  if (!source || !out) throw new Error("Supply --source and a new private --out directory.");
  generate(source, out);
}

function generate(source: string, out: string)
{
  outsideSources(out, [source]);
  const code = codeIdentity();
  const { links, batches, journal, target, hashes } = m10Candidate(source, code.revision);
  const write = (name: string, data: unknown) =>
    writeFileSync(join(out, name), JSON.stringify(data, null, 2), { flag: "wx", mode: 0o600 });
  mkdirSync(out, { mode: 0o700 });
  write("links.json", links);
  write("journal.json", journal);
  for (const item of batches) write(item.name, item.batch);
  if (contentHash(codeIdentity()) !== contentHash(code)) throw new Error("Code changed during planning.");
  const summary = {
    status: "pending", databaseWrites: 0, cards: links.plan.rows.length,
    duplicates: links.duplicates.length, riding: links.riding.length, other: links.other.length,
    descriptions: batches.reduce((total, item) => total + item.rows, 0),
  };
  write("complete.json", { ...summary, code, hashes, target, links: contentHash(links),
    journal: contentHash(journal), batches: batches.map(item => item.hash) });
  console.log(summary);
}
