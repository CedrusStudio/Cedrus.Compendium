import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import type { Assignment, measureCase } from "./panel";
import type { WarriorProfile } from "./profiles";

type Result = ReturnType<typeof measureCase>;

export function runBatch(profiles: WarriorProfile[], cases: Assignment[]): Promise<Result[]>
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
