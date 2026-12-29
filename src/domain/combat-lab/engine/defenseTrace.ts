import type { RoundDefense } from "@/domain/characters/combat/DefenseResolution";
import type { CombatantRuntime } from "./CombatState";
import { activeBuffProfiles, canAct, isStaggered } from "./CombatState";
import { defenseForHit } from "./buffs";
import { describeModeContributions, modeDefenseContributions, type ModeContribution } from "./modeProvenance";

type ModeDefenseTrace =
{
  contributions: ModeContribution[];
  parry: number;
  resistance: number;
  uniqueReduction: number;
};

export type DefenseTrace =
{
  source?: number;
  spent: Omit<RoundDefense, "sources" | "temporaryUnique">;
  resistance: number;
  criticalReduction: number;
  barrierLoss: number;
  remainingBarrier: number;
  temporaryBarrier?: { spent: number; remaining: number };
  falseFeint?: { used: number; remaining: number };
  modes?: ModeDefenseTrace;
};

export function barrierAtImpact(target: CombatantRuntime)
{
  return { total: target.barrier, temporary: target.temporaryBarrier ?? 0 };
}

/** Capture the profile as it was at impact, while the target can still be conscious. */
export function modeDefenseTrace(
  target: CombatantRuntime,
  { melee = false, incomingUnarmed = false, prone = melee }: { melee?: boolean; incomingUnarmed?: boolean; prone?: boolean } = {},
): ModeDefenseTrace | undefined
{
  const contributions = modeDefenseContributions(target, incomingUnarmed);
  if (!contributions) return;
  const defense = defenseForHit(target.snapshot, activeBuffProfiles(target, undefined, incomingUnarmed),
    isStaggered(target), !canAct(target), prone && target.prone, incomingUnarmed);
  if (!defense) return;
  return { contributions, parry: defense.parry, resistance: defense.resistance, uniqueReduction: defense.bonus };
}

export function defenseTrace(
  target: CombatantRuntime,
  before: RoundDefense,
  previousBarrier: ReturnType<typeof barrierAtImpact>,
  resistance: number,
  criticalReduction = 0,
  modes?: ModeDefenseTrace,
): DefenseTrace
{
  const after = target.defenseSpent;
  const remainingTemporary = target.temporaryBarrier ?? 0;
  const temporarySpent = previousBarrier.temporary - remainingTemporary;
  const remainingFeint = after.temporaryUnique ?? 0;
  const feintUsed = (before.temporaryUnique ?? 0) - remainingFeint;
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
    barrierLoss: previousBarrier.total - target.barrier,
    remainingBarrier: target.barrier,
    ...(temporarySpent > 0 && { temporaryBarrier: { spent: temporarySpent, remaining: remainingTemporary } }),
    ...(feintUsed > 0 && { falseFeint: { used: feintUsed, remaining: remainingFeint } }),
    ...(modes && { modes }),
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
  if (trace.falseFeint) parts.push(`Fałszywy Zwód −${trace.falseFeint.used}, zostało ${trace.falseFeint.remaining}`);
  if (trace.barrierLoss > 0) parts.push(`bariera −${trace.barrierLoss}, zostało ${trace.remainingBarrier}`);
  if (trace.temporaryBarrier) parts.push(`w tym tymczasowe PŻ −${trace.temporaryBarrier.spent}, zostało ${trace.temporaryBarrier.remaining}`);
  if (trace.modes)
  {
    const { parry, resistance, uniqueReduction, contributions } = trace.modes;
    parts.push(`profil obrony (parowanie ${parry}, odporność ${resistance}, redukcja unikalna ${uniqueReduction})${describeModeContributions(contributions)}`);
  }
  return parts.length > 0 ? ` · ${parts.join(" · ")}` : "";
}
