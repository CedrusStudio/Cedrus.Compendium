/**
 * Interpreter for `Effect[]`: the bridge between the data-driven maneuver model
 * and the mutable combat state. Applies each effect to the appropriate target,
 * mutating runtime state and appending to the log. Deterministic (injected rng).
 *
 * Targeting convention: `target` receives offensive effects (damage, status,
 * control, push/pull, debuff); `source` receives self effects (heal, buff,
 * resource gains). Resource drains (negative delta) hit the target.
 *
 * Scope note (Etap 1): damage / heal / status / control / chance are fully
 * modelled. `buff` / `debuff` are LOGGED but do not yet mutate stats — applying
 * a BuffProfile mid-fight requires re-deriving the snapshot and is deferred to a
 * later pass (see plan). push / pull / resource are logged (no positional or
 * resource-pool model until Scenario Builder, v0.4).
 */

import { opposedSkills } from "./opposedSkills";
import type { DamageSpec, DamageType, Effect, EffectCondition } from "@/domain/combat-lab/effects/Effect";
import type { CombatantRuntime } from "@/domain/combat-lab/engine/CombatState";
import type { CombatLogBuilder } from "@/domain/combat-lab/engine/CombatLog";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";
import { resolveDamageReduction, dealDamage, healDamage, bypassesBarrier, bypassesDefense } from "@/domain/combat-lab/engine/damage";
import { rollDamageSpec } from "@/domain/combat-lab/engine/rollOffense";
import { isStaggered, activeBuffProfiles, canAct } from "@/domain/combat-lab/engine/CombatState";
import { defenseForHit, effectiveSkills } from "@/domain/combat-lab/engine/buffs";
import { canApplyStatEffect, statEffectDefenseRolls, statEffectToProfile } from "@/domain/combat-lab/effects/statBuff";
import { roll } from "@/domain/characters/combat/Offense";
import { resolveContestedTest, resolveSaveTest } from "@/domain/combat-lab/engine/resolveContestedTest";
import { countScaleSource, scaleTimes, resolveDamageSpecGrade } from "@/domain/combat-lab/engine/scaleSource";
import { barrierAtImpact, defenseTrace, modeDefenseTrace } from "./defenseTrace";
import { sharesModeSource, type ModeSource } from "./modeProvenance";
import { enforceStateStanceExclusion, queueModeRank, syncStanceSuspension } from "./modeLifecycle";
import { consumeSteelResistance, forcedTestOutcome, recordOpponentPerkTrigger, trackOpponentTestSkills } from "./opponentMemory";
import { getEffectPlugin } from "@/domain/combat-lab/plugins/registry";
import { resolveAntiCleave } from "./bestiaryDamage";

export type EffectContext =
{
  random: RandomSource;
  log: Pick<CombatLogBuilder, "push">;
  modeSlot?: "stance" | "state";
  modeSource?: ModeSource;
  /** Direct damage from a declared maneuver counts as its own attack. */
  maneuverAttack?: boolean;
  /** Only the reviewed declaration with the selected claws profile can queue this roll. */
  reviewedClawRoll?: boolean;
  /** Only a maneuver can open an interrupt window. Propagated through nested effects. */
  beforeDamage?: (source: CombatantRuntime, target: CombatantRuntime, category: DamageType, damage: DamageSpec) =>
    boolean | { antiCleaveId: string };
  /** An interrupted hit cancels the rest of that maneuver, including nested branches. */
  interrupted?: boolean;
  onDamage?: (target: CombatantRuntime) => void;
};

export function applyEffects(
  effects: Effect[],
  source: CombatantRuntime,
  target: CombatantRuntime,
  ctx: EffectContext,
): void
{
  for (const effect of effects)
  {
    if (!source.alive || ctx.interrupted) return;
    applyEffect(effect, source, target, ctx);
  }
}

/**
 * Evaluate a `WhenEffect` condition against the current runtime state.
 * Deterministic; unknown/unsupported conditions default to false (safe skip).
 */
export function evaluateCondition(condition: EffectCondition, source: CombatantRuntime, target: CombatantRuntime): boolean
{
  switch (condition.kind)
  {
    case "opponentAttackKind":
      return target.snapshot.attackKind === condition.value;
    case "targetHasStatus":
      return target.statuses.some(s => s.status === condition.status);
    case "selfHasStatus":
      return source.statuses.some(s => s.status === condition.status);
    case "onCritical":
      return source.lastAttack?.critical === true;
    case "onDamageDealt":
      return (source.lastAttack?.dealt ?? 0) > 0;
    case "selfAirborne":
      return source.snapshot.positional?.airborne === true;
    case "opponentCharging":
      return target.snapshot.positional?.charging === true;
    case "hasResource":
      return source.resources[condition.resource] >= condition.min;
    default:
      return false;
  }
}

function applyEffect(
  effect: Effect,
  source: CombatantRuntime,
  target: CombatantRuntime,
  ctx: EffectContext,
): void
{
  switch (effect.type)
  {
    case "damage":
    {
      if (!target.alive) return;
      const reaction = source !== target
        ? ctx.beforeDamage?.(source, target, effect.damageType, resolveDamageSpecGrade(effect.damage, source, target))
        : undefined;
      if (reaction === false)
      {
        ctx.interrupted = true;
        return;
      }
      const raw = rollDamageSpec(resolveDamageSpecGrade(effect.damage, source, target), ctx.random);
      const antiCleave = resolveAntiCleave(raw, effect.damageType, typeof reaction === "object" ? reaction.antiCleaveId : undefined);
      const defense = defenseForHit(target.snapshot, activeBuffProfiles(target), isStaggered(target), !canAct(target), target.prone);
      const before = { ...target.defenseSpent };
      const previousBarrier = barrierAtImpact(target);
      const modes = modeDefenseTrace(target, { prone: true });
      const steelResistance = ctx.maneuverAttack && !bypassesDefense(effect.damageType)
        ? consumeSteelResistance(target, source) : undefined;
      const { dealt, resistance, temporaryReduction } = resolveDamageReduction(
        raw - (antiCleave?.reduction ?? 0), defense, effect.damageType, target.defenseSpent, steelResistance?.rank,
      );
      const remainingHp = dealDamage(target, dealt, bypassesBarrier(effect.damageType), source.snapshot.id);
      ctx.log.push({
        kind: "damage",
        sourceId: source.snapshot.id,
        targetId: target.snapshot.id,
        amount: dealt,
        damageType: effect.damageType,
        remainingHp,
        ...(antiCleave && { antiCleave }),
        ...(steelResistance && { steelResistance: { ...steelResistance, amount: temporaryReduction ?? 0 } }),
        defense: defenseTrace(target, before, previousBarrier, resistance, 0, modes),
      });
      ctx.onDamage?.(target);
      break;
    }

    case "heal":
    {
      const amount = rollDamageSpec(resolveDamageSpecGrade(effect.amount, source, target), ctx.random);
      const remainingHp = healDamage(source, amount);
      ctx.log.push({
        kind: "heal",
        sourceId: source.snapshot.id,
        targetId: source.snapshot.id,
        amount,
        remainingHp,
      });
      syncStanceSuspension(source, ctx.log);
      break;
    }

    case "status":
    {
      const stacks = effect.stacks ?? 1;
      const existing = target.statuses.find(s => s.status === effect.status && !s.bleedingStrike);
      if (existing)
      {
        existing.remaining = Math.max(existing.remaining, effect.duration);
        existing.stacks += stacks;
        if (effect.tick)
        {
          existing.tick = effect.tick;
          existing.sourceId = source.snapshot.id;
        }
      }
      else
      {
        target.statuses.push({ status: effect.status, remaining: effect.duration, stacks, tick: effect.tick,
          ...(effect.tick && { sourceId: source.snapshot.id }) });
      }
      ctx.log.push({
        kind: "statusApplied",
        sourceId: source.snapshot.id,
        targetId: target.snapshot.id,
        status: effect.status,
        duration: effect.duration,
        stacks,
      });
      syncStanceSuspension(target, ctx.log);
      break;
    }

    case "control":
    {
      const existing = target.controls.find(c => c.control === effect.control);
      if (existing) existing.remaining = Math.max(existing.remaining, effect.duration);
      else target.controls.push({ control: effect.control, remaining: effect.duration });
      ctx.log.push({
        kind: "control",
        sourceId: source.snapshot.id,
        targetId: target.snapshot.id,
        control: effect.control,
        duration: effect.duration,
      });
      syncStanceSuspension(target, ctx.log);
      break;
    }

    case "push":
    case "pull":
    {
      ctx.log.push({
        kind: "move",
        sourceId: source.snapshot.id,
        targetId: target.snapshot.id,
        direction: effect.type,
        distance: effect.distance,
      });
      break;
    }

    case "resource":
    {
      const recipient = effect.delta >= 0 ? source : target;
      // Track the essence pool; "action" has no pool (logged only).
      if (effect.resource === "essence")
      {
        recipient.resources.essence = Math.max(0, recipient.resources.essence + effect.delta);
      }
      ctx.log.push({
        kind: "resource",
        targetId: recipient.snapshot.id,
        resource: effect.resource,
        delta: effect.delta,
      });
      break;
    }

    case "buff":
    case "debuff":
    {
      const recipient = effect.type === "buff" ? source : target;
      // The profile is defined in the acting combatant's buff-profile library
      // and applied to the recipient's runtime (raises/lowers offense/defense
      // at resolve time). This is what lets a self-buff maneuver boost the
      // attack that follows it this turn.
      const profile = source.snapshot.buffProfiles.find(p => p.id === effect.profile.profileId);
      if (profile)
      {
        const existing = recipient.activeBuffs.find(b => b.profile.id === profile.id && b.modeSlot === ctx.modeSlot
          && sharesModeSource(b.modeSource, ctx.modeSource));
        if (existing) existing.remaining = Math.max(existing.remaining, effect.duration);
        else recipient.activeBuffs.push({ profile, remaining: effect.duration, modeSlot: ctx.modeSlot,
          ...(ctx.modeSource && { modeSource: ctx.modeSource }) });
      }
      ctx.log.push({
        kind: "buff",
        sourceId: source.snapshot.id,
        targetId: recipient.snapshot.id,
        profileId: effect.profile.profileId,
        duration: effect.duration,
        mode: effect.type,
      });
      break;
    }

    case "stat":
    {
      // Build a throwaway BuffProfile from the inline deltas and apply it as an
      // ActiveBuff — same runtime path as a profile-based buff, so it affects
      // the recipient's effective offense/defense (defensive maneuvers work).
      const recipient = effect.mode === "self" ? source : target;
      if (!canApplyStatEffect(effect, source.snapshot.usesShield)) break;
      const rolledDefense = statEffectDefenseRolls(effect, grade => roll(grade, ctx.random));
      const profile = statEffectToProfile(effect, rolledDefense);
      const roundEnd = effect.roundsIncludingCurrent || effect.roundEnd;
      const existing = recipient.activeBuffs.findIndex(buff =>
        buff.modeSlot === ctx.modeSlot && !!buff.roundEnd === !!roundEnd &&
        sharesModeSource(buff.modeSource, ctx.modeSource) &&
        buff.refreshGroup === effect.refreshGroup && (effect.refreshGroup !== undefined || buff.profile.id === profile.id));
      // An old roundEnd override lasts one round even if its raw duration is larger.
      // Compare effective windows when two clocks refresh the same family.
      const previous = recipient.activeBuffs[existing];
      const inclusive = !!(previous?.roundsIncludingCurrent || effect.roundsIncludingCurrent);
      const previousTime = inclusive && previous?.roundEnd && !previous.roundsIncludingCurrent ? 1 : previous?.remaining ?? 0;
      const requestedTime = inclusive && effect.roundEnd ? 1 : effect.duration;
      const remaining = Math.max(previousTime, requestedTime);
      const buff = {
        profile, modeSlot: ctx.modeSlot, suppressCrit: effect.critDisabled, refreshGroup: effect.refreshGroup,
        ...(ctx.modeSource && { modeSource: ctx.modeSource }),
        roundEnd, ...(inclusive && { roundsIncludingCurrent: true }), physicalDamage: effect.physicalDamage, remaining,
      };
      if (existing < 0) recipient.activeBuffs.push(buff);
      else recipient.activeBuffs[existing] = buff;
      if (effect.critDisabled && !ctx.modeSlot && !roundEnd)
        recipient.critSuppressedRemaining = Math.max(recipient.critSuppressedRemaining, effect.duration);
      ctx.log.push({
        kind: "buff",
        sourceId: source.snapshot.id,
        targetId: recipient.snapshot.id,
        profileId: profile.id,
        duration: inclusive ? remaining : effect.duration,
        mode: effect.mode === "self" ? "buff" : "debuff",
        ...(inclusive ? { roundsIncludingCurrent: true } : ctx.modeSlot || effect.roundEnd ? { roundEnd: true } : {}),
        ...(Object.keys(rolledDefense).length > 0 ? { rolledDefense } : {}),
      });
      break;
    }

    case "stanceRank":
    {
      if (source.legacyW13)
      {
        const chosen = effect.target === "state"
          ? (source.activeState ?? source.activeStance)
          : (source.activeStance ?? source.activeState);
        if (chosen)
        {
          chosen.rankBonus = Math.max(chosen.rankBonus, effect.delta);
          chosen.rankBonusRemaining = Math.max(chosen.rankBonusRemaining, effect.duration);
        }
      }
      else queueModeRank(source, effect);
      ctx.log.push({
        kind: "stanceRank",
        actorId: source.snapshot.id,
        delta: effect.delta,
        duration: effect.duration,
        target: effect.target ?? "stance",
        ...(!source.legacyW13 && { starts: "nextRound" }),
      });
      break;
    }

    case "forbidTag":
    {
      const scope = effect.scope ?? "all";
      const existing = source.forbiddenTags.find(ban => ban.tag === effect.tag && ban.scope === scope && ban.modeSlot === ctx.modeSlot
        && sharesModeSource(ban.modeSource, ctx.modeSource));
      if (existing)
      {
        existing.remaining = Math.max(existing.remaining, effect.duration);
      }
      else
      {
        source.forbiddenTags.push({ tag: effect.tag, scope, remaining: effect.duration, modeSlot: ctx.modeSlot,
          ...(ctx.modeSource && { modeSource: ctx.modeSource }) });
      }
      enforceStateStanceExclusion(source, ctx.log);
      break;
    }

    case "forbidAction":
    {
      // Na `source`, nie `target`: zakaz akcji opisuje, czego NIE MOŻE ten, kto
      // nosi postawę — Pełna Defensywna zabrania atakować sobie, nie wrogowi.
      const existing = source.forbiddenActions.find(ban => ban.action === effect.action && ban.modeSlot === ctx.modeSlot
        && sharesModeSource(ban.modeSource, ctx.modeSource));
      if (existing)
      {
        existing.remaining = Math.max(existing.remaining, effect.duration);
      }
      else
      {
        source.forbiddenActions.push({ action: effect.action, remaining: effect.duration, modeSlot: ctx.modeSlot,
          ...(ctx.modeSource && { modeSource: ctx.modeSource }) });
      }
      break;
    }

    case "multiplier":
    {
      const recipient = effect.mode === "self" ? source : target;
      recipient.activeMultipliers.push({
        target: effect.target,
        factor: effect.factor,
        rounding: effect.rounding ?? "up",
        remaining: effect.duration,
      });
      ctx.log.push({
        kind: "multiplier",
        sourceId: source.snapshot.id,
        targetId: recipient.snapshot.id,
        multiplierTarget: effect.target,
        factor: effect.factor,
        duration: effect.duration,
      });
      break;
    }

    case "roll":
    {
      if (effect.profileDice === "claws" && !ctx.reviewedClawRoll) break;
      // Queue a roll modifier on the caster for an eligible attack this turn.
      source.rollMods.push(effect);
      ctx.log.push({
        kind: "buff",
        sourceId: source.snapshot.id,
        targetId: source.snapshot.id,
        profileId: `roll:${effect.modifier}`,
        duration: 0,
        mode: "buff",
      });
      break;
    }

    case "contested":
    {
      // Obie strony przez `effectiveSkills`: `mode: "target"` nakłada profil
      // o ujemnych wartościach na przeciwnika, więc debuff celu liczy się tak
      // samo jak buff źródła.
      const defenderSkills = trackOpponentTestSkills(source, target);
      const res = resolveContestedTest(
        opposedSkills(source, target),
        opposedSkills(target, source),
        effect,
        ctx.random,
        defenderSkills,
      );
      const opponentPerk = recordOpponentPerkTrigger(source, target, defenderSkills, forcedTestOutcome(-res.margin));
      ctx.log.push({
        kind: "contestedTest",
        ...(opponentPerk && { opponentPerk }),
        sourceId: source.snapshot.id,
        targetId: target.snapshot.id,
        attackerResult: res.attackerResult,
        defenderResult: res.defenderResult,
        margin: res.margin,
        win: res.win,
      });
      if (res.win)
      {
        // onWin effects hit the opponent by default, or the caster ("self" —
        // defensive tests like Akrobatyka that self-buff on a win).
        const recipient = effect.onWinTarget === "self" ? source : target;
        applyEffects(effect.onWin, source, recipient, ctx);
        if (effect.perMargin)
        {
          const per = Math.max(1, effect.perMargin.per);
          let times = Math.floor(res.margin / per);
          if (effect.perMargin.cap !== undefined) times = Math.min(times, effect.perMargin.cap);
          for (let i = 0; i < times; i++) applyEffects([effect.perMargin.effect], source, recipient, ctx);
        }
      }
      break;
    }

    case "save":
    {
      // The saver (target by default) rolls its pool vs a fixed ST. On failure,
      // onFail effects hit the saver, scaled by the margin of failure.
      const saver = effect.who === "self" ? source : target;
      const saverSkills = effectiveSkills(saver.snapshot.skills, activeBuffProfiles(saver));
      const selectedSkills = trackOpponentTestSkills(source, saver);
      const res = resolveSaveTest(saverSkills, effect, ctx.random, selectedSkills);
      const opponentPerk = recordOpponentPerkTrigger(source, saver, selectedSkills, forcedTestOutcome(res.roll - res.st));
      ctx.log.push({
        kind: "saveTest", targetId: saver.snapshot.id, roll: res.roll, st: res.st, failMargin: res.failMargin, failed: res.failed,
        ...(opponentPerk && { opponentPerk }),
      });
      if (res.failed)
      {
        applyEffects(effect.onFail, source, saver, ctx);
        if (effect.perMarginOfFailure)
        {
          const per = Math.max(1, effect.perMarginOfFailure.per);
          let times = Math.floor(res.failMargin / per);
          if (effect.perMarginOfFailure.cap !== undefined) times = Math.min(times, effect.perMarginOfFailure.cap);
          for (let i = 0; i < times; i++) applyEffects([effect.perMarginOfFailure.effect], source, saver, ctx);
        }
      }
      break;
    }

    case "when":
    {
      if (evaluateCondition(effect.condition, source, target))
      {
        applyEffects(effect.then, source, target, ctx);
      }
      break;
    }

    case "scale":
    {
      const count = countScaleSource(effect.source, source, target);
      const times = scaleTimes(count, effect.per, effect.cap);
      for (let i = 0; i < times; i++) applyEffects([effect.effect], source, target, ctx);
      break;
    }

    case "chance":
    {
      const passed = ctx.random() * 100 < effect.chance;
      ctx.log.push({ kind: "chanceRolled", sourceId: source.snapshot.id, chance: effect.chance, passed });
      if (passed)
      {
        applyEffects(effect.then, source, target, ctx);
      }
      break;
    }

    case "custom":
    {
      // Plugin-provided effect: behaviour comes from the registry. Unknown types
      // are a safe no-op (the plugin simply isn't loaded in this context).
      getEffectPlugin(effect.effectType)?.apply(effect, source, target, ctx);
      break;
    }
  }
}
