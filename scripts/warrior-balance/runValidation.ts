import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { summarizeFight, type PairedOutcome } from "@/domain/combat-lab/analysis/designer/pairedComparison";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { resolvePolicy } from "@/domain/combat-lab/engine/ai/resolvePolicy";
import { DUEL_20_RULES_VERSION, DUEL_14_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { revision } from "./revision";
import { guardTiming } from "./guardTiming";
import { caps, comparisons, range, type Comparison } from "./validationPanel";
import type { WarriorProfile } from "./profiles";
import type { measureCase } from "./panel";
import type { Seat } from "./measure";

const hashes = {
  inputs: "9565f2b19eaaba95bee26e133953fc3b6e11f0fda493cc565ca17fea625d5f08",
  shortlist: "adfab74944a52bd93d1fa3f6f88f3bc929a3b426675468d02f105ecb915025a0",
  remaining: "face14ab703ee767acbd0601e67d62f50fc61cf093b7442b9c191406d836d8ab",
};

function pinned<T>(dir: string, key: keyof typeof hashes): T
{
  const bytes = readFileSync(join(dir, key + ".json"));
  if (createHash("sha256").update(bytes).digest("hex") !== hashes[key])
    throw new Error("Unexpected W18 data: " + key);
  return JSON.parse(bytes.toString("utf8"));
}

const codes = { eliminationWin: "W", eliminationLoss: "L", timeoutWin: "+", timeoutLoss: "-", draw: "D", unresolved: "?" } satisfies Record<PairedOutcome, string>;

function series(arm: Comparison["arms"][number], seat: Seat, maxRounds: number)
{
  const { a, b, label, policy, timing, guardId } = arm;
  const normal = resolvePolicy({ name: policy })!;
  const subject = timing && guardId ? guardTiming(normal, guardId, timing) : normal;
  const opponent = resolvePolicy({ name: policy === "basicAttack" ? policy : "balanced" })!;
  const [left, right, policyA, policyB] = seat === "A"
    ? [a, b, subject, opponent] as const : [b, a, opponent, subject] as const;
  const result = {
    label, policy, seat, outcomes: "", rounds: 0, hpLost: 0, rivalHpLost: 0,
    uses: 0, usedFights: 0, parryGranted: 0, penaltyCharged: 0,
  };
  for (let seed = range.seedStart; seed < range.seedStart + range.count; seed++)
  {
    const log = runCombat(left, right, {
      policyA, policyB, seed, maxRounds, legacyInitiative: true, legacyReactionWindows: true, legacyFollowUpStrike: true,
    });
    const row = summarizeFight(log, a, b);
    if (log.seed !== seed || row.rounds > maxRounds) throw new Error("Unexpected duel.");
    result.outcomes += codes[row.outcome];
    result.rounds += row.rounds;
    result.hpLost += row.hpLost.A;
    result.rivalHpLost += row.hpLost.B;
    if (!guardId) continue;
    const before = result.uses;
    for (const event of log.events)
    {
      if (!("actorId" in event) || event.actorId !== a.id) continue;
      if (event.kind === "reaction" && event.maneuverId === guardId)
      {
        result.uses++;
        result.parryGranted += event.guardParry ?? 0;
      }
      if (event.kind === "attack" || event.kind === "rangedAttack") result.penaltyCharged += event.guardPenalty ?? 0;
    }
    if (before !== result.uses) result.usedFights++;
  }
  return result;
}

function main()
{
  const { values, tokens } = parseArgs({ tokens: true, options: { archive: { type: "string" }, out: { type: "string" } } });
  if (tokens.length !== 2 || !values.archive || !values.out) throw new Error("Specify --archive and --out.");
  const source = realpathSync(values.archive);
  const target = resolve(values.out);
  const out = join(realpathSync(dirname(target)), basename(target));
  const path = relative(source, out);
  if (path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path))
    throw new Error("Choose a destination outside the W18 input directory.");
  const commit = revision();
  const inputs = pinned<{ profiles: WarriorProfile[]; rules: string }>(source, "inputs");
  if (inputs.rules !== DUEL_14_RULES_VERSION) throw new Error("Unexpected rules.");
  type Cases = ReturnType<typeof measureCase>[];
  loadPlugins();
  const cases = comparisons(inputs.profiles, [...pinned<Cases>(source, "shortlist"), ...pinned<Cases>(source, "remaining")]);
  const seats: Seat[] = ["A", "B"];
  const expected = cases.reduce((n, c) => n + c.arms.length, 0) * caps.length * seats.length * range.count;
  const header = { commit, node: process.version, hashes, sourceRules: inputs.rules, rules: DUEL_20_RULES_VERSION, range, caps, codes, expected };
  mkdirSync(out, { mode: 0o700 });
  const save = (name: string, data: unknown) =>
    writeFileSync(join(out, name + ".json"), JSON.stringify(data) + "\n", { flag: "wx", mode: 0o600 });
  save("plan", header);
  let fights = 0;
  const results = cases.map(({ arms, ...info }) => {
    const runs = caps.map(maxRounds => {
      const rows = arms.flatMap(arm => seats.map(seat => series(arm, seat, maxRounds)));
      fights += rows.reduce((n, row) => n + row.outcomes.length, 0);
      return { maxRounds, rows };
    });
    console.log(info.kind, info.subject, info.rival, fights);
    return { ...info, runs };
  });
  if (fights !== expected || revision() !== commit) throw new Error("Incomplete run or source change.");
  save("results", { ...header, fights, results });
  console.log("Complete", fights);
}

main();
