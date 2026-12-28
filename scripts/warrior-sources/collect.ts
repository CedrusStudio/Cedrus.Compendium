import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { COMBAT_RULES_VERSION, DUEL_6_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { configurations, study, type Cooldown, type Variant } from "./scenario";
import { observe, verifyPair } from "./observe";

type Counts = { wins: number; limits: number };
const empty = (): Counts => ({ wins: 0, limits: 0 });

function exportJson(directory: string, name: string, value: unknown, limit = Infinity)
{
  const json = JSON.stringify(value);
  if (Buffer.byteLength(json) > limit) throw new Error("Workbench scenario too large");
  writeFileSync(join(directory, name + ".json"), json, { flag: "wx" });
}

function collectPhase(phase: keyof typeof study.phases, cooldown: Cooldown, directory: string)
{
  const cases = configurations(cooldown);
  const csv = ["seed,armor,role,stance,variant,first,outcome,hp,enemyHp,rounds,uses,resisted,spent"];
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
      const joined = new Map<string, ReturnType<typeof observe>>();
      for (const assignment of cases)
      {
        const { armor, role, stance, fight, variant } = assignment;
        const pair = [armor, role, stance].join(",");
        const key = pair + "," + variant;
        if (seen.has(key)) throw new Error("Duplicate W7 assignment");
        seen.add(key);
        const log = fight(seed);
        const result = observe(log, assignment);
        if (variant === "joined") joined.set(pair, result);
        else verifyPair(joined.get(pair)!, result);
        const firstA = role === "A" ? result.first : 1 - result.first;
        startsA ??= firstA;
        if (log.seed !== seed || firstA !== startsA) throw new Error("Unpaired W7 assignment");
        csv.push([seed, key, result.first, result.outcome, result.hp, result.enemyHp, result.rounds,
          result.uses, result.resisted, result.spent].join(","));
        if (seed === start) exportJson(directory, [stance, armor, role, variant].join("-"), log);

        if (stance === "none") continue;
        const counts = variant === "joined" ? a : b;
        const win = Number(result.outcome === "win");
        counts.wins += win;
        counts.limits += Number(result.outcome !== "win" && result.outcome !== "loss");
        const cell = variant + armor;
        cells.set(cell, (cells.get(cell) ?? 0) + win);
      }
      if (seen.size !== study.roles.length * study.protections.length * study.stances.length * study.variants.length)
        throw new Error("Incomplete W7 seed");
    }
    const unit = (key: keyof Counts) => ({
      id: String(block), a: { events: a[key], trials }, b: { events: b[key], trials },
    });
    wins.push(unit("wins"));
    limits.push(unit("limits"));
  }
  writeFileSync(join(directory, "outcomes.csv"), csv.join("\n") + "\n", { flag: "wx" });
  const plan = {
    population: study.id + " " + phase + " CD" + cooldown + ", " + DUEL_6_RULES_VERSION + ". Synthetic 47 HP melee, focal armor 2 or 6, opponent armor 5.",
    source: "model", stopping_rule: "fixed",
  };
  for (const [file, units, metric, threshold] of [
    ["paired", wins, "knockout wins", "5 pp absolute margin. Check both phases and pace."],
    ["limits", limits, "timeouts including points and ties", "Flag increases above 2 pp."],
  ] as const)
  {
    exportJson(directory, file, {
      schema_version: 1, analysis: "paired-units", units,
      plan: {
        ...plan, unit: "Eight paired seeds per block starting at " + start,
        exposure: "32 fights per arm per block, two player slots and two armor values, 10 rounds max.",
        estimand: "Split minus joined against Defensive III, " + metric + " per start.",
        practical_effect: threshold,
      },
    }, 65536);
  }
  const count = (variant: Variant, armor: typeof study.protections[number]) => cells.get(variant + armor);
  exportJson(directory, "factorial", {
    schema_version: 1, analysis: "factorial-2x2",
    plan: {
      ...plan, unit: "fixed configuration",
      exposure: (trials * study.blocks / 2) + " starts per cell using both roles and common seeds.",
      estimand: "Knockout wins. X splits the hit against Defensive III. Z changes focal armor 2 to 6.",
      practical_effect: "Descriptive interaction in counts. Divide by exposure per cell for a rate.",
    },
    y00: count("joined", 2), y10: count("split", 2),
    y01: count("joined", 6), y11: count("split", 6),
  }, 65536);
  return csv.length - 1;
}

/** Never resume into existing evidence. A failed phase cannot produce a completion receipt. */
export function collectStudy(directory: string)
{
  // duel-23 replays these frozen duel-6 fixtures with their original initiative, reactions and pairs.
  if (COMBAT_RULES_VERSION !== "duel-23") throw new Error("Requalify the W7 study for this engine version");
  mkdirSync(directory);
  const counts: Record<string, number> = {};
  for (const phase of Object.keys(study.phases) as (keyof typeof study.phases)[])
  {
    for (const cooldown of study.cooldowns)
    {
      const key = phase + "-" + cooldown;
      const target = join(directory, key);
      mkdirSync(target);
      counts[key] = collectPhase(phase, cooldown, target);
    }
  }
  const receipt = { study, rules: DUEL_6_RULES_VERSION, counts };
  exportJson(directory, "receipt", receipt);
  return receipt;
}
