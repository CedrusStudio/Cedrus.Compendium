import { createRoundDefense } from "./damage";
import type { Effect } from "../effects/Effect";
import type { ActionPolicy } from "./ai/policy";
import { availableStanceChanges, canEnterStance } from "./actionEconomy";
import { applyEffects, type EffectContext } from "./applyEffect";
import type { SnapshotMode } from "./CombatantSnapshot";
import { canAct, toActiveMode, type ActiveMode, type CombatantRuntime } from "./CombatState";
import { activeModeEffects, activeModeGrade, activeStances, advanceModeRanks, clearStancePassives, enforceStancePair, enforceStateStanceExclusion,
  excludesStance, leaveSecondaryStance, leaveStance, modeSource, refreshModeRank, reportModeRank, syncStanceSuspension } from "./modeLifecycle";
import { projectedStance } from "./stanceManeuvers";
import type { ModeSlot } from "./modeProvenance";

/** Only ongoing bonuses belong to the declaration. Damage, triggers and
 * independent timed effects still fire on the wearer's turn. */
function isPassive(effect: Effect): boolean
{
  switch (effect.type)
  {
    case "stat": return effect.mode === "self" && !effect.roundEnd && !effect.roundsIncludingCurrent && effect.duration <= 1;
    case "buff": return effect.duration <= 1;
    case "forbidTag":
    case "forbidAction": return effect.duration === 0;
    default: return false;
  }
}

export function passiveModeEffects(mode: SnapshotMode): Effect[]
{
  return (mode.variantsByGrade[mode.baseGrade] ?? []).filter(isPassive);
}

export function stateStanceExclusion(stance: SnapshotMode, state?: SnapshotMode): string | undefined
{
  if (!state) return;
  for (const effect of passiveModeEffects(state))
    if (effect.type === "forbidTag" && excludesStance(stance, effect)) return effect.tag;
}

function openRound(actor: CombatantRuntime, log: EffectContext["log"]): void
{
  actor.defenseSpent = createRoundDefense();
  actor.activeBuffs = actor.activeBuffs.filter(buff => {
    if (buff.modeSlot) return false;
    if (!buff.roundEnd) return true;
    if (buff.roundsIncludingCurrent && --buff.remaining > 0) return true;
    if (buff.modeSource) log.push({ kind: "modeLifecycle", actorId: actor.snapshot.id, modeSource: buff.modeSource,
      change: "effectExpired", effect: buff.profile.id, reason: "koniec rundy" });
    return false;
  });
  actor.forbiddenTags = actor.forbiddenTags.filter(ban => !ban.modeSlot);
  actor.forbiddenActions = actor.forbiddenActions.filter(ban => !ban.modeSlot);
  if (!actor.legacyW13)
  {
    for (const active of activeStances(actor)) delete active.flash;
    advanceModeRanks(actor);
    return;
  }
  for (const active of [actor.activeStance, actor.activeState])
  {
    if (active && active.rankBonusRemaining > 0 && --active.rankBonusRemaining === 0) active.rankBonus = 0;
  }
}

export function applyModeEffects(
  effects: Effect[], slot: ModeSlot, actor: CombatantRuntime, opponent: CombatantRuntime, ctx: EffectContext, passive = false,
  activeOverride?: ActiveMode,
): void
{
  if (effects.length === 0) return;
  const active = activeOverride ?? (slot === "stance" ? actor.activeStance : actor.activeState);
  if (!active) return;
  const source = actor.legacyW13 ? undefined : { ...modeSource(active, slot), ownerId: actor.snapshot.id };
  applyEffects(effects, actor, opponent, {
    ...ctx,
    ...(passive && { modeSlot: slot }),
    ...(source && { modeSource: source, log: { push: event => ctx.log.push({ ...event, modeSource: event.modeSource ?? source }) } }),
  });
}

function enterMode(actor: CombatantRuntime, active: ActiveMode, slot: ModeSlot, ctx: EffectContext): void
{
  ctx.log.push({ kind: "modeLifecycle", actorId: actor.snapshot.id, modeSource: modeSource(active, slot), change: "entered" });
}

export function applyStancePassives(
  active: ActiveMode, actor: CombatantRuntime, opponent: CombatantRuntime, ctx: EffectContext,
): void
{
  applyModeEffects(activeModeEffects(active).filter(isPassive), "stance", actor, opponent, ctx, true, active);
}

export function enterSecondaryStance(
  actor: CombatantRuntime, opponent: CombatantRuntime, mode: SnapshotMode, ctx: EffectContext,
): boolean
{
  if (actor.secondaryStance || !canEnterStance(actor, mode, actor.activeStance)) return false;
  const active = toActiveMode(mode);
  if (!active) return false;
  actor.secondaryStance = active;
  refreshModeRank(actor, active, "stance");
  enterMode(actor, active, "stance", ctx);
  applyStancePassives(active, actor, opponent, ctx);
  return true;
}

export function flashStances(actor: CombatantRuntime, opponent: CombatantRuntime, ctx: EffectContext): void
{
  const changed: ActiveMode[] = [];
  for (const active of activeStances(actor))
  {
    if (active.flash) continue;
    const previous = activeModeGrade(active);
    active.flash = true;
    if (activeModeGrade(active) === previous) continue;
    reportModeRank(actor, active, "stance", previous, ctx.log);
    clearStancePassives(actor, active);
    changed.push(active);
  }
  enforceStancePair(actor, ctx.log);
  for (const active of activeStances(actor))
    if (changed.includes(active)) applyStancePassives(active, actor, opponent, ctx);
}

function applyStanceBans(active: ActiveMode, actor: CombatantRuntime, opponent: CombatantRuntime, ctx: EffectContext): void
{
  const bans = activeModeEffects(active).filter(effect =>
    (effect.type === "forbidTag" || effect.type === "forbidAction") && isPassive(effect));
  applyModeEffects(bans, "stance", actor, opponent, ctx, true, active);
}

function declaration(
  actor: CombatantRuntime, opponent: CombatantRuntime, policy: ActionPolicy, secondary: boolean, distanceST?: number,
): SnapshotMode | undefined
{
  if (!canAct(actor) || (secondary && !actor.perfection)) return;
  const changes = availableStanceChanges(actor, secondary);
  if (changes.length)
  {
    const standing = secondary ? { ...actor, activeStance: actor.secondaryStance } : actor;
    const pick = policy.chooseAction(standing, opponent, [{ kind: "pass" }, ...changes],
      secondary ? { kind: "stanceChoice", primary: actor.activeStance, distanceST } : undefined);
    if (pick.kind === "stanceChange" && changes.some(c => c.kind === "stanceChange" && c.stance === pick.stance))
      return pick.stance;
  }

  const reenter = secondary ? actor.stanceReentry?.secondary : actor.stanceReentry?.primary;
  const fixed = secondary ? actor.snapshot.perfectionStance : actor.snapshot.stance;
  const other = secondary ? actor.activeStance : actor.secondaryStance;
  if (reenter && fixed && canEnterStance(actor, fixed, other)) return fixed;
}

function stanceDeclarations(actor: CombatantRuntime, opponent: CombatantRuntime, policy: ActionPolicy, distanceST?: number)
{
  const primary = declaration(actor, opponent, policy, false);
  if (!actor.perfection) return { primary };
  if (!primary) return { primary, secondary: declaration(actor, opponent, policy, true, distanceST) };

  // Only bans affect legality. Project the incoming primary without firing its bonuses or advancing the duel RNG.
  const activeStance = projectedStance(actor, primary);
  const projected = { ...actor, activeStance, forbiddenTags: [...actor.forbiddenTags], forbiddenActions: [...actor.forbiddenActions] };
  if (actor.activeStance) clearStancePassives(projected, actor.activeStance);
  applyStanceBans(activeStance, projected, opponent, { random: () => 0, log: { push: () => {} } });
  return { primary, secondary: declaration(projected, opponent, policy, true, distanceST) };
}

function applyStanceDeclaration(
  actor: CombatantRuntime, slot: "activeStance" | "secondaryStance", next: SnapshotMode | undefined,
  previousGrade: number | undefined, ctx: EffectContext, round: number,
): void
{
  if (next)
  {
    const from = actor[slot]?.mode.name ?? null;
    if (slot === "secondaryStance") leaveSecondaryStance(actor, ctx.log, "zmiana postawy");
    else if (!actor.legacyW13) leaveStance(actor, ctx.log, "zmiana postawy");

    const active = toActiveMode(next);
    actor[slot] = active;
    if (actor.stanceReentry)
    {
      if (slot === "activeStance") actor.stanceReentry.primary = false;
      if (!actor.stanceReentry.primary && !actor.stanceReentry.secondary) delete actor.stanceReentry;
    }
    if (!actor.legacyW13 && active) refreshModeRank(actor, active, "stance");
    const chosen = !actor.legacyW13 && active ? modeSource(active, "stance") : undefined;
    ctx.log.push({ kind: "stanceChange", actorId: actor.snapshot.id, from, to: next.name,
      grade: chosen?.grade ?? next.baseGrade, timing: "roundStart", ...(chosen && { modeSource: chosen }) });
  }
  else if (!actor.legacyW13 && actor[slot])
  {
    const active = actor[slot];
    if (round === 1) enterMode(actor, active, "stance", ctx);
    reportModeRank(actor, active, "stance", previousGrade, ctx.log);
  }
}

/** Both declarations see the same pre-change state. Neither side gets a free
 * attack, status tick or turn from declaring a mode. */
export function beginRoundModes(
  a: CombatantRuntime, b: CombatantRuntime,
  policies: Map<string, ActionPolicy>, ctx: EffectContext, round = 1, distanceST?: number,
): void
{
  const priorGrades = new Map([...activeStances(a), ...activeStances(b)].map(active => [active, activeModeGrade(active)]));
  for (const actor of [a, b])
  {
    openRound(actor, ctx.log);
    const state = actor.activeState;
    if (!actor.legacyW13 && state)
    {
      if (round === 1) enterMode(actor, state, "state", ctx);
      const previous = activeModeGrade(state);
      refreshModeRank(actor, state, "state");
      reportModeRank(actor, state, "state", previous, ctx.log);
    }
    // A state's bans (e.g. Amok) already restrict the stance choice.
    const opponent = actor === a ? b : a;
    applyModeEffects(activeModeEffects(state).filter(isPassive), "state", actor, opponent, ctx, true);
    enforceStateStanceExclusion(actor, ctx.log);
    if (!actor.legacyW13)
    {
      // Restrictions of the current stances remain in effect during the declaration.
      for (const active of activeStances(actor)) refreshModeRank(actor, active, "stance");
      enforceStancePair(actor, ctx.log);
      for (const active of activeStances(actor)) applyStanceBans(active, actor, opponent, ctx);
    }
  }
  const choiceA = stanceDeclarations(a, b, policies.get(a.snapshot.id)!, distanceST);
  const choiceB = stanceDeclarations(b, a, policies.get(b.snapshot.id)!, distanceST);
  for (const actor of [a, b])
  {
    const { primary, secondary } = actor === a ? choiceA : choiceB;
    applyStanceDeclaration(actor, "activeStance", primary, actor.activeStance && priorGrades.get(actor.activeStance), ctx, round);
    applyStanceDeclaration(actor, "secondaryStance", secondary,
      actor.secondaryStance && priorGrades.get(actor.secondaryStance), ctx, round);
    enforceStancePair(actor, ctx.log);
    syncStanceSuspension(actor, ctx.log);
    for (const active of activeStances(actor)) applyStancePassives(active, actor, actor === a ? b : a, ctx);
  }
}

export function turnModeEffects(active: ActiveMode | undefined): Effect[]
{
  return activeModeEffects(active).filter(effect => !isPassive(effect));
}
