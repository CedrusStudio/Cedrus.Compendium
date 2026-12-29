import { roll } from "@/domain/characters/combat/Offense";
import { defaultDiceGrade } from "@/domain/diceDefaults";
import type { RandomSource } from "../rng/Rng";
import type { CombatLogBuilder } from "./CombatLog";
import type { CombatantRuntime } from "./CombatState";
import { leaveAllStances } from "./modeLifecycle";

export type DissonanceReceipt =
{
  hpLost: number;
  st: number;
  roll: number;
  failed: boolean;
  failMargin: number;
  balanceFallback?: true;
  balanceVariantBonus?: number;
  droppedStances?: string[];
};

const fallbackBalance = { grade: defaultDiceGrade, bonus: 0 };

function difficulty(hpLost: number): number
{
  return 3 + Math.floor(hpLost / 5);
}

/** Probability of failure given a hit with the specified HP loss. */
export function dissonanceFailureChance(target: CombatantRuntime, hpLost: number): number
{
  const { grade, bonus } = target.snapshot.balance ?? fallbackBalance;
  const sides = grade * 2;
  return Math.min(sides, Math.max(0, difficulty(hpLost) - bonus)) / sides;
}

/** Roll after damage and before logging the hit. A tie fails. */
export function resolveDissonance(
  target: CombatantRuntime, hpLost: number, random: RandomSource,
): DissonanceReceipt
{
  const balance = target.snapshot.balance ?? fallbackBalance;
  const st = difficulty(hpLost);
  const result = roll(balance.grade, random) + balance.bonus;
  const failed = result <= st;
  const droppedStances = failed
    ? [target.activeStance, target.secondaryStance].flatMap(active => active ? [active.mode.name] : [])
    : [];
  return {
    hpLost, st, roll: result, failed, failMargin: Math.max(0, st - result),
    ...(!target.snapshot.balance && { balanceFallback: true }),
    ...(target.snapshot.balanceVariant && { balanceVariantBonus: balance.bonus }),
    ...(droppedStances.length > 0 && { droppedStances }),
  };
}

/** Apply after logging the hit so stance exits follow their cause in the replay. */
export function applyDissonance(
  target: CombatantRuntime, receipt: DissonanceReceipt, log: Pick<CombatLogBuilder, "push">,
): void
{
  if (!receipt.failed) return;
  leaveAllStances(target, log, "Strzał Dysonansu I", true);
  target.stanceLock = true;
}
