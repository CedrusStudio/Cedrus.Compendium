import { createRoundDefense } from "./damage";
import type { Effect } from "../effects/Effect";
import { variantEffectsAt } from "../effects/ModeDefinition";
import type { ActionPolicy } from "./ai/policy";
import { availableStanceChanges } from "./actionEconomy";
import { applyEffects, type EffectContext } from "./applyEffect";
import type { SnapshotMode } from "./CombatantSnapshot";
import { canAct, toActiveMode, type ActiveMode, type CombatantRuntime } from "./CombatState";

function activeEffects(active: ActiveMode | undefined): Effect[]
{
  if (!active) return [];
  return variantEffectsAt({ variantsByGrade: active.mode.variantsByGrade, grades: active.grades },
    active.mode.baseGrade + active.rankBonus);
}

/** Only ongoing bonuses belong to the declaration. Damage, triggers and
 * independent timed effects still fire on the wearer's turn. */
function isPassive(effect: Effect): boolean
{
  switch (effect.type)
  {
    case "stat": return effect.mode === "self" && !effect.roundEnd && effect.duration <= 1;
    case "buff": return effect.duration <= 1;
    case "forbidTag":
    case "forbidAction": return effect.duration === 0;
    default: return false;
  }
}

function openRound(actor: CombatantRuntime): void
{
  actor.defenseSpent = createRoundDefense();
  actor.activeBuffs = actor.activeBuffs.filter(buff => !buff.modeSlot && !buff.roundEnd);
  actor.forbiddenTags = actor.forbiddenTags.filter(ban => !ban.modeSlot);
  actor.forbiddenActions = actor.forbiddenActions.filter(ban => !ban.modeSlot);
  for (const active of [actor.activeStance, actor.activeState])
  {
    if (active && active.rankBonusRemaining > 0 && --active.rankBonusRemaining === 0) active.rankBonus = 0;
  }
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
  policies: Map<string, ActionPolicy>, ctx: EffectContext,
): void
{
  for (const actor of [a, b])
  {
    openRound(actor);
    // A state's bans (e.g. Amok) already restrict the stance choice.
    const effects = activeEffects(actor.activeState).filter(isPassive);
    if (effects.length) applyEffects(effects, actor, actor === a ? b : a, { ...ctx, modeSlot: "state" });
  }
  const choiceA = declaration(a, b, policies.get(a.snapshot.id)!);
  const choiceB = declaration(b, a, policies.get(b.snapshot.id)!);
  for (const actor of [a, b])
  {
    const next = actor === a ? choiceA : choiceB;
    if (next)
    {
      const from = actor.activeStance?.mode.name ?? null;
      actor.activeStance = toActiveMode(next);
      ctx.log.push({ kind: "stanceChange", actorId: actor.snapshot.id, from, to: next.name, grade: next.baseGrade, timing: "roundStart" });
    }
    const effects = activeEffects(actor.activeStance).filter(isPassive);
    if (effects.length) applyEffects(effects, actor, actor === a ? b : a, { ...ctx, modeSlot: "stance" });
  }
}

export function turnModeEffects(active: ActiveMode | undefined): Effect[]
{
  return activeEffects(active).filter(effect => !isPassive(effect));
}
