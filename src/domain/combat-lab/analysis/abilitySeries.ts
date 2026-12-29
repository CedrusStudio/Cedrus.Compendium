import type { CombatLog } from "../engine/CombatLog";
import type { CombatantSnapshot } from "../engine/CombatantSnapshot";
import { collectAbilityEvidence, type AbilityEvidence } from "./abilityEvidence";

type Observation = AbilityEvidence["observations"][number];
export type ObservedKind = Observation["kind"];
export type AbilitySample = Pick<Observation, "eventIndex" | "kind" | "detail" | "grade" | "choice"> & { seed: number };

export type AbilityTotal = Omit<AbilityEvidence, "observations"> & {
  declarations: number;
  declaredFights: number;
  activeFights: number;
  capacityFights: number;
  capacityDetail?: string;
  /** Subset of effectFights. Only the contest result, holding both rolls fixed. */
  decisiveContestFights: number;
  costFights: number;
  effectFights: number;
  failedFights: number;
  interruptedFights: number;
  limitedFights: number;
  sample?: AbilitySample;
};

export function abilityKey(ability: Omit<AbilityEvidence, "observations">): string
{
  return JSON.stringify([ability.combatantId, ability.kind, ability.id, ability.name, ability.grade]);
}

// Keep only counters and one pointer per rank. One fight can contain both a
// failed attempt and a later successful use. Never sum columns as outcomes.
export function abilitySeries(a: CombatantSnapshot, b: CombatantSnapshot)
{
  const priority: Record<ObservedKind, number> = {
    declared: 0, reactive: 0, limited: 1, active: 2, cost: 3, capacity: 4, failed: 5, interrupted: 6, effect: 7,
  };
  const participants = [a, b];
  const totals = new Map<string, AbilityTotal>();
  return {
    add(log: CombatLog)
    {
      for (const { observations, ...identity } of collectAbilityEvidence(log, participants))
      {
        const key = abilityKey(identity);
        let total = totals.get(key);
        if (!total)
        {
          total = {
            ...identity, declarations: 0, declaredFights: 0, activeFights: 0, capacityFights: 0, decisiveContestFights: 0, costFights: 0, effectFights: 0,
            failedFights: 0, interruptedFights: 0, limitedFights: 0,
          };
          totals.set(key, total);
        }
        const seen = new Set<ObservedKind>();
        let decisive = false;
        for (const { kind, eventIndex, detail, grade, choice } of observations)
        {
          if (kind === "declared" || kind === "reactive") total.declarations++;
          if (kind === "capacity") total.capacityDetail ??= detail;
          const changed = detail === "artifice-contest-win-changed";
          if (changed) decisive = true;
          if (!total.sample || priority[kind] > priority[total.sample.kind] ||
            (changed && total.sample.detail !== detail))
            total.sample = { seed: log.seed, eventIndex, kind, detail, grade, choice };
          seen.add(kind);
        }
        if (seen.has("declared") || seen.has("reactive")) total.declaredFights++;
        if (decisive) total.decisiveContestFights++;
        if (seen.has("capacity")) total.capacityFights++;
        if (seen.has("cost")) total.costFights++;
        if (seen.has("active")) total.activeFights++;
        if (seen.has("effect")) total.effectFights++;
        if (seen.has("failed")) total.failedFights++;
        if (seen.has("interrupted")) total.interruptedFights++;
        if (seen.has("limited")) total.limitedFights++;
      }
    },
    rows: () => [...totals.values()],
  };
}
