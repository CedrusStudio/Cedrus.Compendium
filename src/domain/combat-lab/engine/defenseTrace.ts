import type { RoundDefense } from "@/domain/characters/combat/DefenseResolution";
import type { CombatantRuntime } from "./CombatState";

export type DefenseTrace =
{
  source?: number;
  spent: Omit<RoundDefense, "sources">;
  resistance: number;
  criticalReduction: number;
  barrierLoss: number;
  remainingBarrier: number;
};

export function defenseTrace(
  target: CombatantRuntime,
  before: RoundDefense,
  previousBarrier: number,
  resistance: number,
  criticalReduction = 0,
): DefenseTrace
{
  const after = target.defenseSpent;
  return {
    source: after.sources > before.sources ? after.sources : undefined,
    spent: {
      parry: after.parry - before.parry,
      dodge: after.dodge - before.dodge,
      block: after.block - before.block,
      armor: after.armor - before.armor,
      unique: after.unique - before.unique,
    },
    resistance,
    criticalReduction,
    barrierLoss: previousBarrier - target.barrier,
    remainingBarrier: target.barrier,
  };
}

export function describeDefense(trace?: DefenseTrace): string
{
  if (!trace) return "";
  const parts: string[] = [];
  if (trace.source !== undefined) parts.push(`źródło nr ${trace.source}`);
  const layers = [
    ["redukcja krytyków", trace.criticalReduction],
    ["odporność", trace.resistance],
    ["parowanie", trace.spent.parry],
    ["unik", trace.spent.dodge],
    ["blok", trace.spent.block],
    ["zbroja", trace.spent.armor],
    ["redukcja unikalna", trace.spent.unique],
  ] as const;
  for (const [label, amount] of layers)
  {
    if (amount > 0) parts.push(`${label} −${amount}`);
  }
  if (trace.barrierLoss > 0) parts.push(`bariera −${trace.barrierLoss}, zostało ${trace.remainingBarrier}`);
  return parts.length > 0 ? ` · ${parts.join(" · ")}` : "";
}
