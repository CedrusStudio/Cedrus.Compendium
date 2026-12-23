import { parentPort, workerData } from "node:worker_threads";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { measureCase, type Assignment } from "./panel";
import type { WarriorProfile } from "./profiles";

const { profiles, tasks }: { profiles: WarriorProfile[]; tasks: Assignment[] } = workerData;
loadPlugins();
for (const assignment of tasks) parentPort!.postMessage(measureCase(profiles, assignment));
