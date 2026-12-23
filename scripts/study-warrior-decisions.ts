import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { collectStudy } from "./warrior-decisions/collect";

const { values, tokens } = parseArgs({ options: { out: { type: "string" } }, tokens: true });
if (tokens.length !== 1 || !values.out?.trim()) throw new Error("Specify --out=<new-directory>");
console.log(JSON.stringify(collectStudy(resolve(values.out))));
