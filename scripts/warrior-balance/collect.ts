import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { COMBAT_RULES_VERSION, DUEL_6_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { configurations, study, type Armor, type Stance } from "./scenario";
import { observe } from "./observe";

type Counts = { wins: number; limits: number };
const empty = (): Counts => ({ wins: 0, limits: 0 });

function exportJson(directory: string, name: string, value: unknown, limit = Infinity)
{
  const json = JSON.stringify(value);
  if (Buffer.byteLength(json) > limit) throw new Error("Workbench scenario too large");
  writeFileSync(join(directory, name + ".json"), json, { flag: "wx" });
}

function collectPhase(phase: keyof typeof study.phases, directory: string)
{
  const cases = configurations();
  const csv = ["seed,armor,role,stance,first,outcome,hp,enemyHp,rounds"];
  const cells = new Map<string, number>();
  const wins = [];
  const limits = [];
  const trials = study.blockSize * study.roles.length * study.protections.length;
  const start = study.phases[phase];
  for (let block = 0; block < study.blocks; block++)
  {
    const a = empty();
    const b = empty();
    for (let i = 0; i < study.blockSize; i++)
    {
      const seed = start + block * study.blockSize + i;
      const seen = new Set<string>();
      let startsA: number | undefined;
      for (const { armor, role, stance, fight } of cases)
      {
        const key = [armor, role, stance].join(",");
        if (seen.has(key)) throw new Error("Duplicate W6 assignment");
        seen.add(key);
        const log = fight(seed);
        const result = observe(log);
        const firstA = role === "A" ? result.first : 1 - result.first;
        startsA ??= firstA;
        if (log.seed !== seed || firstA !== startsA) throw new Error("Unpaired W6 assignment");
        csv.push([seed, key, result.first, result.outcome, result.hp, result.enemyHp, result.rounds].join(","));
        if (seed === start) exportJson(directory, [stance, armor, role].join("-"), log);

        if (stance === "none") continue;
        const counts = stance === "defensive" ? a : b;
        const win = Number(result.outcome === "win");
        counts.wins += win;
        counts.limits += Number(result.outcome !== "win" && result.outcome !== "loss");
        const cell = stance + armor;
        cells.set(cell, (cells.get(cell) ?? 0) + win);
      }
      if (seen.size !== study.roles.length * study.protections.length * study.stances.length)
        throw new Error("Incomplete W6 seed");
    }
    const unit = (key: keyof Counts) => ({
      id: String(block), a: { events: a[key], trials }, b: { events: b[key], trials },
    });
    wins.push(unit("wins"));
    limits.push(unit("limits"));
  }
  writeFileSync(join(directory, "outcomes.csv"), csv.join("\n") + "\n", { flag: "wx" });
  const plan = {
    population: study.id + " " + phase + ", " + DUEL_6_RULES_VERSION + ". Synthetic 47 HP melee, focal armor 2 or 6, opponent armor 5.",
    source: "model", stopping_rule: "fixed",
  };
  for (const [file, units, metric, threshold] of [
    ["paired", wins, "knockout wins", "5 pp absolute margin. Check both phases and pace."],
    ["limits", limits, "timeouts including points and ties", "At most 2 pp increase for the stronger stance."],
  ] as const)
  {
    exportJson(directory, file, {
      schema_version: 1, analysis: "paired-units", units,
      plan: {
        ...plan, unit: "Eight paired seeds per block starting at " + start,
        exposure: "32 fights per arm per block, two player slots and two armor values, 10 rounds max.",
        estimand: "Offensive III minus Defensive III, " + metric + " per start.",
        practical_effect: threshold,
      },
    }, 65536);
  }
  const count = (stance: Exclude<Stance, "none">, armor: Armor) => cells.get(stance + armor);
  exportJson(directory, "factorial", {
    schema_version: 1, analysis: "factorial-2x2",
    plan: {
      ...plan, unit: "fixed configuration",
      exposure: (trials * study.blocks / 2) + " starts per cell using both roles and common seeds.",
      estimand: "Knockout wins. X switches Defensive III to Offensive III. Z changes focal armor 2 to 6.",
      practical_effect: "Descriptive interaction in counts. Divide by exposure per cell for a rate.",
    },
    y00: count("defensive", 2), y10: count("offensive", 2),
    y01: count("defensive", 6), y11: count("offensive", 6),
  }, 65536);
  return csv.length - 1;
}

/** Never resume into existing evidence. A failed phase cannot produce a completion receipt. */
export function collectStudy(directory: string)
{
  // duel-23 replays these frozen duel-6 fixtures with their original initiative, reactions and pairs.
  if (COMBAT_RULES_VERSION !== "duel-23") throw new Error("Requalify the W6 study for this engine version");
  mkdirSync(directory);
  const counts: Record<string, number> = {};
  for (const phase of Object.keys(study.phases) as (keyof typeof study.phases)[])
  {
    const target = join(directory, phase);
    mkdirSync(target);
    counts[phase] = collectPhase(phase, target);
  }
  const receipt = { study, rules: DUEL_6_RULES_VERSION, counts };
  exportJson(directory, "receipt", receipt);
  return receipt;
}
