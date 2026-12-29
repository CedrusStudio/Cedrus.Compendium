import type { SnapshotMode } from "./CombatantSnapshot";
import type { CombatLogBuilder, FlashChange } from "./CombatLog";
import { toActiveMode, type ActiveMode, type CombatantRuntime } from "./CombatState";
import { activeModeEffects, activeModeGrade, activeStances, leaveSecondaryStance, refreshModeRank, stanceExcludes } from "./modeLifecycle";

/** A new declaration inherits running accumulation, never another stance's flash. */
export function projectedStance(actor: CombatantRuntime, mode: SnapshotMode): ActiveMode
{
  const next = toActiveMode(mode)!;
  refreshModeRank(actor, next, "stance");
  return next;
}

export function incompatibleStances(primary: SnapshotMode, secondary: SnapshotMode): boolean
{
  return primary.name === secondary.name || stanceExcludes(toActiveMode(primary)!, secondary) ||
    stanceExcludes(toActiveMode(secondary)!, primary);
}

export function flashChanges(actor: CombatantRuntime): FlashChange[]
{
  return activeStances(actor).map(active => ({
    name: active.mode.name, from: activeModeGrade(active), to: activeModeGrade({ ...active, flash: true }),
  }));
}

export function canFlash(actor: CombatantRuntime): boolean
{
  if (actor.stanceLock) return false;
  return activeStances(actor).some(active => {
    const next = { ...active, flash: true };
    return activeModeGrade(next) > activeModeGrade(active) && activeModeEffects(next).length > 0;
  });
}

/** Both clocks count the current own turn, including a lost one. Losing stances does not end Perfekcja. */
export function finishStanceTurn(actor: CombatantRuntime, log: Pick<CombatLogBuilder, "push">)
{
  const stanceLockEnded = actor.stanceLock;
  delete actor.stanceLock;
  const perfectionRemaining = actor.perfection && --actor.perfection.ownTurns;
  if (perfectionRemaining === 0)
  {
    leaveSecondaryStance(actor, log, "koniec Perfekcji");
    delete actor.perfection;
  }
  return {
    ...(perfectionRemaining !== undefined && { perfectionRemaining }),
    ...(stanceLockEnded && { stanceLockEnded: true as const }),
  };
}
