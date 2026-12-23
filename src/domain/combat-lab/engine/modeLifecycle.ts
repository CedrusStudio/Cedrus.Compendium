import { matchesTagBan } from "../effects/warriorModes";
import type { ForbidTagEffect, StanceRankEffect } from "../effects/Effect";
import { variantEffectsAt, variantGradeAt } from "../effects/ModeDefinition";
import type { CombatLogBuilder } from "./CombatLog";
import { canAct, isStaggered, type ActiveMode, type CombatantRuntime, type ModeRankEffect } from "./CombatState";
import type { SnapshotMode } from "./CombatantSnapshot";
import type { ModeSlot, ModeSource } from "./modeProvenance";

type Log = Pick<CombatLogBuilder, "push">;

export function activeModeGrade(active: ActiveMode): number
{
  return variantGradeAt(active.grades, active.mode.baseGrade + active.rankBonus) ?? active.mode.baseGrade;
}

export function activeModeEffects(active: ActiveMode | undefined)
{
  if (!active) return [];
  return variantEffectsAt({ variantsByGrade: active.mode.variantsByGrade, grades: active.grades },
    active.mode.baseGrade + active.rankBonus);
}

export function modeSource(active: ActiveMode, slot: ModeSlot, grade = activeModeGrade(active)): ModeSource
{
  return { slot, name: active.mode.name, grade, ...(grade > 1 && active.mode.warlordChoice && { choice: active.mode.warlordChoice }) };
}

export function queueModeRank(actor: CombatantRuntime, effect: StanceRankEffect): void
{
  if (!effect.duration || !effect.delta) return;
  const slot = effect.target ?? "stance";
  const changes = actor.modeRankEffects ??= [];
  const match = changes.find(change => change.pending && change.slot === slot && change.delta === effect.delta);
  if (match) match.remaining = Math.max(match.remaining, effect.duration);
  else changes.push({ slot, delta: effect.delta, pending: true, remaining: effect.duration });
}

export function advanceModeRanks(actor: CombatantRuntime): void
{
  actor.modeRankEffects = actor.modeRankEffects?.filter(change => {
    if (!change.pending) return --change.remaining > 0;
    change.pending = false;
    return true;
  });
}

export function refreshModeRank(actor: CombatantRuntime, active: ActiveMode, slot: ModeSlot): void
{
  const change = actor.modeRankEffects?.reduce<ModeRankEffect | undefined>((best, rank) => {
    if (rank.pending || rank.slot !== slot) return best;
    if (!best || rank.delta > best.delta || (rank.delta === best.delta && rank.remaining > best.remaining)) return rank;
    return best;
  }, undefined);
  active.rankBonus = change?.delta ?? 0;
  active.rankBonusRemaining = change?.remaining ?? 0;
}

export function reportModeRank(
  actor: CombatantRuntime, active: ActiveMode, slot: ModeSlot, previous: number | undefined, log: Log,
): void
{
  const source = modeSource(active, slot);
  if (previous !== undefined && previous !== source.grade)
    log.push({ kind: "modeLifecycle", actorId: actor.snapshot.id, modeSource: source,
      change: active.rankBonus ? "rankChanged" : "rankExpired",
      ...(source.grade > 1 && active.mode.warlordGrades && !source.choice && { reason: "brak zadeklarowanego wariantu premii" }) });
}

export function excludesStance(stance: SnapshotMode, ban: Pick<ForbidTagEffect, "tag" | "scope">): boolean
{
  return matchesTagBan(stance.tags, ban, "stances");
}

/** A state can cause a complete exit. Leaving the state will not restore this stance. */
export function enforceStateStanceExclusion(actor: CombatantRuntime, log: Log): void
{
  const stance = actor.activeStance;
  if (actor.legacyW13 || !stance) return;
  const ban = actor.forbiddenTags.find(ban => ban.modeSource?.slot === "state" && excludesStance(stance.mode, ban));
  if (!ban?.modeSource) return;
  leaveStance(actor, log, `stan „${ban.modeSource.name}” wyklucza znacznik „${ban.tag}”`);
}

export function leaveStance(actor: CombatantRuntime, log: Log, reason: string): void
{
  if (!actor.activeStance) return;
  log.push({ kind: "modeLifecycle", actorId: actor.snapshot.id, modeSource: modeSource(actor.activeStance, "stance"),
    change: "left", reason });
  actor.activeStance = undefined;
  actor.activeBuffs = actor.activeBuffs.filter(buff => buff.modeSlot !== "stance");
  actor.forbiddenTags = actor.forbiddenTags.filter(ban => ban.modeSlot !== "stance");
  actor.forbiddenActions = actor.forbiddenActions.filter(ban => ban.modeSlot !== "stance");
}

export function syncStanceSuspension(actor: CombatantRuntime, log: Log): void
{
  if (actor.legacyW13 || !actor.activeStance) return;
  const reason = isStaggered(actor) ? "oszołomienie" : !canAct(actor) ? "postać nie może działać" : undefined;
  const active = actor.activeStance;
  if (!!active.suspended === !!reason) return;
  active.suspended = !!reason;
  log.push({ kind: "modeLifecycle", actorId: actor.snapshot.id, modeSource: modeSource(active, "stance"),
    change: reason ? "suppressed" : "resumed", ...(reason && { reason }) });
}
