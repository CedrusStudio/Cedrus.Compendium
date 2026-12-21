/**
 * Simulation Web Worker. Runs the (pure, deterministic) simulation loop off the
 * main thread so the UI stays responsive during 100k-fight runs, posting
 * progress updates as it goes.
 *
 * Instantiate from the UI with:
 *   new Worker(new URL("./simulation.worker.ts", import.meta.url))
 * (Next.js / Turbopack bundles this automatically.)
 */

import { COMBAT_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { runSimulation } from "@/domain/combat-lab/simulation/runSimulation";
import { resolvePolicy } from "@/application/combat-lab/worker/policyResolver";
import type {
  SimulationWorkerRequest,
  SimulationWorkerResponse,
} from "@/application/combat-lab/worker/simulationMessages";

import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";

loadPlugins();

const ctx = self as unknown as Worker;

ctx.addEventListener("message", (event: MessageEvent<SimulationWorkerRequest>) =>
{
  const request = event.data;

  try
  {
    if (request.rulesVersion !== undefined && request.rulesVersion !== COMBAT_RULES_VERSION)
    {
      throw new Error("Simulation rules version mismatch.");
    }
    const { results, summary } = runSimulation(
      {
        a: request.a,
        b: request.b,
        count: request.count,
        seedStart: request.seedStart,
        policyA: resolvePolicy(request.policyA),
        policyB: resolvePolicy(request.policyB),
        maxRounds: request.maxRounds,
        distanceST: request.distanceST,
      },
      (completed, total) => post({ type: "progress", completed, total }),
    );

    post({
      type: "done",
      summary,
      results: request.includeResults === false ? [] : results,
    });
  }
  catch (error)
  {
    post({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
});

function post(message: SimulationWorkerResponse): void
{
  ctx.postMessage(message);
}
