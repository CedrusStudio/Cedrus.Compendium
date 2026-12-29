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
  return variantGradeAt(active.grades, active.mode.baseGrade + active.rankBonus + (active.flash ? 1 : 0)) ?? active.mode.baseGrade;
}

export function activeModeEffects(active: ActiveMode | undefined)
{
  if (!active) return [];
  return variantEffectsAt({ variantsByGrade: active.mode.variantsByGrade, grades: active.grades },
    active.mode.baseGrade + active.rankBonus + (active.flash ? 1 : 0));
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
      change: active.rankBonus || active.flash ? "rankChanged" : "rankExpired",
      ...(source.grade > 1 && active.mode.warlordGrades && !source.choice && { reason: "brak zadeklarowanego wariantu premii" }) });
}

export function excludesStance(stance: SnapshotMode, ban: Pick<ForbidTagEffect, "tag" | "scope">): boolean
{
  return matchesTagBan(stance.tags, ban, "stances");
}

export function stanceExcludes(source: ActiveMode, target: SnapshotMode): boolean
{
  return activeModeEffects(source).some(effect =>
    effect.type === "forbidTag" && effect.duration === 0 && excludesStance(target, effect));
}

/** Resolve simultaneous rank changes against the same pair before removing either source. */
export function enforceStancePair(actor: CombatantRuntime, log: Log): void
{
  const { activeStance: primary, secondaryStance: secondary } = actor;
  if (!primary || !secondary) return;
  const dropPrimary = stanceExcludes(secondary, primary.mode);
  const dropSecondary = stanceExcludes(primary, secondary.mode);
  if (dropPrimary) leaveStance(actor, log, "wykluczenie przez postawę " + secondary.mode.name);
  if (dropSecondary) leaveSecondaryStance(actor, log, "wykluczenie przez postawę " + primary.mode.name);
}

export function activeStances(actor: CombatantRuntime): ActiveMode[]
{
  return [actor.activeStance, actor.secondaryStance].filter((stance): stance is ActiveMode => !!stance);
}

/** A state can cause a complete exit. Leaving the state will not restore this stance. */
export function enforceStateStanceExclusion(actor: CombatantRuntime, log: Log): void
{
  if (actor.legacyW13) return;
  for (const [slot, stance] of [["activeStance", actor.activeStance], ["secondaryStance", actor.secondaryStance]] as const)
  {
    if (!stance) continue;
    const ban = actor.forbiddenTags.find(ban => ban.modeSource?.slot === "state" && excludesStance(stance.mode, ban));
    if (ban?.modeSource) leaveStanceSlot(actor, slot, log, `stan „${ban.modeSource.name}” wyklucza znacznik „${ban.tag}”`);
  }
}

export function clearStancePassives(actor: CombatantRuntime, active: ActiveMode): void
{
  const belongsToStance = (entry: { modeSlot?: ModeSlot; modeSource?: ModeSource }) =>
    entry.modeSlot === "stance" && (actor.legacyW13 || entry.modeSource?.name === active.mode.name);
  actor.activeBuffs = actor.activeBuffs.filter(buff => !belongsToStance(buff));
  actor.forbiddenTags = actor.forbiddenTags.filter(ban => !belongsToStance(ban));
  actor.forbiddenActions = actor.forbiddenActions.filter(ban => !belongsToStance(ban));
}

function leaveStanceSlot(
  actor: CombatantRuntime, slot: "activeStance" | "secondaryStance", log: Log, reason: string,
): void
{
  const active = actor[slot];
  if (!active) return;
  log.push({ kind: "modeLifecycle", actorId: actor.snapshot.id, modeSource: modeSource(active, "stance"),
    change: "left", reason });
  actor[slot] = undefined;
  clearStancePassives(actor, active);
}

export function leaveStance(actor: CombatantRuntime, log: Log, reason: string): void
{
  leaveStanceSlot(actor, "activeStance", log, reason);
}

export function leaveSecondaryStance(actor: CombatantRuntime, log: Log, reason: string): void
{
  if (actor.stanceReentry?.primary) actor.stanceReentry.secondary = false;
  else delete actor.stanceReentry;
  leaveStanceSlot(actor, "secondaryStance", log, reason);
}

export function leaveAllStances(actor: CombatantRuntime, log: Log, reason: string, allowReentry = false): void
{
  const primary = !!actor.activeStance || !!actor.stanceReentry?.primary;
  const secondary = !!actor.secondaryStance || !!actor.stanceReentry?.secondary;
  leaveStance(actor, log, reason);
  leaveSecondaryStance(actor, log, reason);
  actor.stanceReentry = allowReentry && (primary || secondary) ? { primary, secondary } : undefined;
}

export function syncStanceSuspension(actor: CombatantRuntime, log: Log): void
{
  if (actor.legacyW13) return;
  const reason = isStaggered(actor) ? "oszołomienie" : !canAct(actor) ? "postać nie może działać" : undefined;
  for (const active of activeStances(actor))
  {
    if (!!active.suspended === !!reason) continue;
    active.suspended = !!reason;
    log.push({ kind: "modeLifecycle", actorId: actor.snapshot.id, modeSource: modeSource(active, "stance"),
      change: reason ? "suppressed" : "resumed", ...(reason && { reason }) });
  }
}
