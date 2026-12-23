import { createRoundDefense } from "./damage";
import type { Effect } from "../effects/Effect";
import type { ActionPolicy } from "./ai/policy";
import { availableStanceChanges } from "./actionEconomy";
import { applyEffects, type EffectContext } from "./applyEffect";
import type { SnapshotMode } from "./CombatantSnapshot";
import { canAct, toActiveMode, type ActiveMode, type CombatantRuntime } from "./CombatState";
import { activeModeEffects, activeModeGrade, advanceModeRanks, enforceStateStanceExclusion, excludesStance, leaveStance, modeSource, refreshModeRank,
  reportModeRank, syncStanceSuspension } from "./modeLifecycle";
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
): void
{
  if (effects.length === 0) return;
  const active = slot === "stance" ? actor.activeStance : actor.activeState;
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

function declaration(actor: CombatantRuntime, opponent: CombatantRuntime, policy: ActionPolicy): SnapshotMode | undefined
{
  if (!canAct(actor)) return;
  const changes = availableStanceChanges(actor);
  if (!changes.length) return;
  const pick = policy.chooseAction(actor, opponent, [{ kind: "pass" }, ...changes]);
  if (pick.kind === "stanceChange" && changes.some(c => c.kind === "stanceChange" && c.stance === pick.stance))
    return pick.stance;
}

/** Both declarations see the same pre-change state. Neither side gets a free
 * attack, status tick or turn from declaring a mode. */
export function beginRoundModes(
  a: CombatantRuntime, b: CombatantRuntime,
  policies: Map<string, ActionPolicy>, ctx: EffectContext, round = 1,
): void
{
  const priorGradeA = a.activeStance && activeModeGrade(a.activeStance);
  const priorGradeB = b.activeStance && activeModeGrade(b.activeStance);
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
    if (!actor.legacyW13 && actor.activeStance)
    {
      // Restrictions of the current stance remain in effect during the declaration.
      refreshModeRank(actor, actor.activeStance, "stance");
      const bans = activeModeEffects(actor.activeStance).filter(effect =>
        (effect.type === "forbidTag" || effect.type === "forbidAction") && isPassive(effect));
      applyModeEffects(bans, "stance", actor, opponent, ctx, true);
    }
  }
  const choiceA = declaration(a, b, policies.get(a.snapshot.id)!);
  const choiceB = declaration(b, a, policies.get(b.snapshot.id)!);
  for (const actor of [a, b])
  {
    const next = actor === a ? choiceA : choiceB;
    if (next)
    {
      const from = actor.activeStance?.mode.name ?? null;
      if (!actor.legacyW13) leaveStance(actor, ctx.log, "zmiana postawy");
      actor.activeStance = toActiveMode(next);
      if (!actor.legacyW13 && actor.activeStance) refreshModeRank(actor, actor.activeStance, "stance");
      const chosen = !actor.legacyW13 && actor.activeStance ? modeSource(actor.activeStance, "stance") : undefined;
      ctx.log.push({ kind: "stanceChange", actorId: actor.snapshot.id, from, to: next.name,
        grade: chosen?.grade ?? next.baseGrade, timing: "roundStart", ...(chosen && { modeSource: chosen }) });
    }
    const stance = actor.activeStance;
    if (!actor.legacyW13 && stance)
    {
      if (!next)
      {
        if (round === 1) enterMode(actor, stance, "stance", ctx);
        reportModeRank(actor, stance, "stance", actor === a ? priorGradeA : priorGradeB, ctx.log);
      }
      syncStanceSuspension(actor, ctx.log);
    }
    applyModeEffects(activeModeEffects(stance).filter(isPassive), "stance", actor, actor === a ? b : a, ctx, true);
  }
}

export function turnModeEffects(active: ActiveMode | undefined): Effect[]
{
  return activeModeEffects(active).filter(effect => !isPassive(effect));
}
