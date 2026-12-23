import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { readPerkEffects, verifyPerkEffectCards, writePerkEffects } from "./perkEffects";
import { outsideSources } from "./rehearse";

const { values } = parseArgs({ options: {
  "from-backup": { type: "string" }, out: { type: "string" },
  verify: { type: "string" }, sha256: { type: "string" }, "cards-out": { type: "string" }, choices: { type: "string" },
} });
const { "from-backup": directory, out, verify, sha256, "cards-out": cardsOut, choices } = values;
if (!directory) throw new Error("Supply --from-backup.");

if (out && !verify && !sha256 && !cardsOut && !choices)
{
  const result = await writePerkEffects(directory, out);
  console.log(JSON.stringify({ kind: result.document.kind, version: result.document.version, sha256: result.sha256, ranks: result.document.ranks.length }));
}
else if (!out && verify && sha256 && cardsOut)
{
  outsideSources(cardsOut, [directory]);
  const document = await readPerkEffects(verify, directory, sha256);
  const selections: unknown = choices ? JSON.parse(await readFile(choices, "utf8")) : [];
  const report = await verifyPerkEffectCards(directory, document, selections);
  await writeFile(cardsOut, JSON.stringify({ ...report, perkEffectsSha256: sha256 }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify(report.summary));
}
else
{
  throw new Error("Supply --out to compile, or --verify, --sha256 and --cards-out to verify and inspect the cards.");
}
