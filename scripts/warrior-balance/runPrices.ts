import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { COMBAT_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { inspectExport } from "../warrior-review/audit";
import { assign, guardChecks, panel, type Assignment, type measureCase } from "./panel";
import { loadBalanceProfiles, type WarriorProfile } from "./profiles";

type Result = ReturnType<typeof measureCase>;

function revision()
{
  const cwd = fileURLToPath(new URL("../../", import.meta.url));
  const git = (...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true }).trim();
  if (git("status", "--porcelain", "--untracked-files=all", "--", "scripts", "src", "package.json", "package-lock.json"))
    throw new Error("Run the study from a committed source tree.");
  return git("rev-parse", "HEAD");
}

function runBatch(profiles: WarriorProfile[], cases: Assignment[]): Promise<Result[]>
{
  const threads = Math.min(4, availableParallelism(), cases.length);
  const workers: Worker[] = [];
  const jobs = Array.from({ length: threads }, (_, index) =>
    new Promise<Result[]>((done, reject) => {
      const tasks = cases.filter((_, i) => i % threads === index);
      const worker = new Worker(new URL("./priceWorker.ts", import.meta.url), { workerData: { profiles, tasks } });
      workers.push(worker);
      const results: Result[] = [];
      worker.on("message", (result: Result) => results.push(result));
      worker.on("error", reject);
      worker.on("exit", code => {
        if (code !== 0 || results.length !== tasks.length) reject(new Error("Incomplete comparison batch."));
        else done(results);
      });
    }));
  return Promise.all(jobs)
    .then(runs => runs.flat().sort((a, b) => a.position - b.position || a.pair - b.pair))
    .catch(async error => {
      await Promise.allSettled(workers.map(worker => worker.terminate()));
      throw error;
    });
}

async function main()
{
  const { values, tokens } = parseArgs({ tokens: true, options: { current: { type: "string" }, out: { type: "string" } } });
  if (tokens.length !== 2 || !values.current || !values.out) throw new Error("Specify --current and --out.");
  const source = realpathSync(values.current);
  const target = resolve(values.out);
  const out = join(realpathSync(dirname(target)), basename(target));
  const path = relative(source, out);
  if (path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path))
    throw new Error("Choose an output outside the source.");
  const commit = revision();
  const { hashes } = inspectExport(source, commit).evidence;
  const digest = createHash("sha256").update(JSON.stringify(Object.keys(hashes).sort().map(key => [key, hashes[key]]))).digest("hex");
  if (digest !== "e5614435400a99a2773a684ab4f1b67fd3b8f7eda3c226b9ce6e3455a876f2ef" ||
    COMBAT_RULES_VERSION !== "duel-14") throw new Error("The W18 reference export or rules do not match.");
  loadPlugins();
  const profiles = loadBalanceProfiles(source, hashes);
  const assignments = assign(profiles);
  const first = assignments.filter(a => a.confirm);
  const rest = assignments.filter(a => !a.confirm);
  const cohort = first.map(a => profiles[a.subject].position).join(",");
  if (cohort !== "2,4,10,20,26,28,32,37,38,44,45,46,47,51,53" ||
      profiles.length !== 54 || profiles.filter(p => p.unarmed).length !== 10 || assignments.length !== 89 ||
      profiles.filter(p => p.pairs.length).length !== 40) throw new Error("W17 cohort drift.");

  mkdirSync(out, { mode: 0o700 });
  const save = (name: string, value: unknown) =>
    writeFileSync(join(out, name + ".json"), JSON.stringify(value) + "\n", { flag: "wx", mode: 0o600 });
  save("inputs", { commit, node: process.version, rules: COMBAT_RULES_VERSION, hashes, panel, profiles, assignments });
  console.log("Prepared W17 profiles and 15 confirmation cases.");
  const confirmed = await runBatch(profiles, first);
  save("shortlist", confirmed);
  console.log("Completed confirmation cases. Screening remaining pairs.");
  const other = await runBatch(profiles, rest);
  save("remaining", other);
  const guards = guardChecks(profiles);
  save("guards", guards);
  if (revision() !== commit) throw new Error("Study source changed.");
  const results = [...confirmed, ...other];
  const screening = results.reduce((n, r) => n + r.screening.estimate.fightsPerArm * 3, 0);
  const confirmation = results.reduce((n, r) => n + (r.confirmation?.estimate.fightsPerArm ?? 0) * 3, 0);
  const sensitivity = results.filter(r => r.unarmed).length * 6 * panel.screening.count;
  const guard = guards.length * 8 * panel.screening.count;
  const completion = { screening, confirmation, sensitivity, guard, total: screening + confirmation + sensitivity + guard };
  save("completed", completion);
  console.log(JSON.stringify(completion));
}

main().catch(error => {
  // Avoid dumping character names, private paths or records in runner logs.
  console.error("W18 incomplete. Check the clean checkout, verified export, new output path and cohort.", error?.code ?? error?.name);
  process.exitCode = 1;
});
