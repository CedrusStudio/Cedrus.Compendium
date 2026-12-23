import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { revision } from "../warrior-balance/revision";
import { rehearse } from "./rehearse";

const { values } = parseArgs({ options: {
  input: { type: "string" }, history: { type: "string", multiple: true }, out: { type: "string" },
  source: { type: "string" },
} });
const { input, history, out, source } = values;
if (!input || !history?.length || !out || !source || !/^[0-9a-f]{40}$/u.test(source))
  throw new Error("Supply --input, --history (repeatable), --out and --source (full export revision).");
const cwd = fileURLToPath(new URL("../../", import.meta.url));
const engine = revision();
execFileSync("git", ["--no-lazy-fetch", "cat-file", "-e", source + "^{commit}"], { cwd, windowsHide: true });
console.log(JSON.stringify(rehearse(input, history, out, source, engine, revision), null, 2));
