import { canUseCombatAction, type CombatAction } from "@/domain/characters/combat/CombatActions";
import { canAntiCleave, selectDevilDamageDie } from "./bestiaryDamage";
import { canFlash, projectedStance } from "./stanceManeuvers";
import { activeModeEffects, stanceExcludes } from "./modeLifecycle";
import { gatherStrengthRounds, gloveGuardReduction } from "./bestiaryRounds";
import { canDeclareAdrenaline } from "./bestiaryTraits";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { DamageType, ForbiddenActionKind } from "@/domain/combat-lab/effects/Effect";
import { DEVIL_AEGIS_COST } from "./restoredRules";
import { bypassesBarrier } from "./damage";
import { canTradeArmor, knightWeapon } from "./warriorTactics";
import { bypassesDefense } from "@/domain/characters/combat/DefenseResolution";
import { canChooseSureBlow, estimatedInstinctiveAttackGain } from "./sureBlow";
import { isAttributeBlow, powerParryValue } from "./attributeBlows";
import { canUseWarriorMelee, isWarriorMelee } from "./warriorMelee";
import { canUseDuelContest, isDuelContest } from "./duelContestRules";
import { isWarriorShot } from "./warriorShots";
import { canUseAssassinAttack, isAssassinAttack } from "./assassinDice";
import { canUseShotManeuver } from "./resolveRangedAttack";
import { canUseRelentlessBlows, cunningValue } from "./warriorContests";
import { effectiveOffense, effectivePrecision, effectiveSkills } from "./buffs";
import { martialValue } from "./unarmed";
import { selectDefaultOffense, type SnapshotMode, type SnapshotSpell } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { ActiveMode, CombatantRuntime } from "@/domain/combat-lab/engine/CombatState";
import { activeBuffProfiles, canAct, isStaggered, modeApplies } from "@/domain/combat-lab/engine/CombatState";
import { matchesTagBan, includesAttack } from "../effects/warriorModes";

export type Action =
  | { kind: "attack" }
  | { kind: "ranged" }
  | { kind: "maneuver"; maneuver: ManeuverDefinition }
  | { kind: "spell"; spell: SnapshotSpell }
  /** Stance declarations at round start cost no attack or maneuver. */
  | { kind: "stanceChange"; stance: SnapshotMode }
  | { kind: "pass" };

export function actionCost(runtime: CombatantRuntime, action: Exclude<Action, { kind: "stanceChange" | "pass" }>): CombatAction
{
  if (action.kind === "maneuver" || action.kind === "spell")
  {
    const { id, cooldown, castTime } = action.kind === "maneuver" ? action.maneuver : action.spell;
    return { kind: action.kind, id, castTime, cooldown };
  }
  return { kind: action.kind === "ranged" && runtime.snapshot.attackKind === "rangedMagic" ? "powerAttack" : "attack" };
}

function canManeuver(runtime: CombatantRuntime, maneuver: ManeuverDefinition): boolean
{
  return maneuver.simulatable !== false && (maneuver.effects.length > 0 || !!maneuver.warrior)
    && canUseCombatAction(actionCost(runtime, { kind: "maneuver", maneuver }), runtime.actions)
    && !isTagForbidden(runtime, maneuver.tags, "maneuvers")
    && (runtime.legacyW13 || !isActionForbidden(runtime, "attack") ||
      !includesAttack(maneuver.effects, runtime.legacyW16, runtime.legacyTargetPenalties));
}

export function isReactiveManeuver(maneuver: ManeuverDefinition): boolean
{
  return maneuver.warrior !== "preciseStrike" && maneuver.warrior !== "trickKick" &&
    (maneuver.castTime === "Natychmiastowa" || maneuver.castTime === "Nadnatychmiastowa");
}

export function beforeAttackManeuver(maneuver: ManeuverDefinition): boolean
{
  return maneuver.warrior === "bansheeCry" || maneuver.warrior === "flash";
}

function canFlashBeforeAttack(runtime: CombatantRuntime, maneuver: ManeuverDefinition): boolean
{
  if (!canFlash(runtime)) return false;
  const attack = selectDefaultOffense(runtime.snapshot) && availableAttack(runtime);
  if (attack) return true;
  const actions = [...runtime.actions, actionCost(runtime, { kind: "maneuver", maneuver })];
  return availableSpells(runtime).some(spell => canUseCombatAction(actionCost(runtime, spell), actions));
}

export function availableProactiveManeuvers(runtime: CombatantRuntime, opponent?: CombatantRuntime): Action[]
{
  if (!canAct(runtime) || isStaggered(runtime) || isActionForbidden(runtime, "maneuvers")) return [];

  const actions: Action[] = [];
  for (const maneuver of runtime.snapshot.maneuvers)
  {
    if (maneuver.warrior === "perfection")
    {
      const second = runtime.snapshot.perfectionStance;
      if (second && runtime.activeStance && runtime.activeStance.mode.review?.support !== "manual" &&
        activeModeEffects(runtime.activeStance).length && !runtime.secondaryStance && !runtime.perfection &&
        canEnterStance(runtime, second, runtime.activeStance) && canManeuver(runtime, maneuver))
        actions.push({ kind: "maneuver", maneuver });
      continue;
    }
    if (beforeAttackManeuver(maneuver))
    {
      const eligible = maneuver.warrior === "flash" ? canFlashBeforeAttack(runtime, maneuver) : !isActionForbidden(runtime, "attack");
      if (eligible && canManeuver(runtime, maneuver))
        actions.push({ kind: "maneuver", maneuver });
      continue;
    }
    if (maneuver.warrior)
    {
      if (maneuver.warrior === "gatherStrength" && (runtime.gatherStrength || gatherStrengthRounds(runtime) <= 0)) continue;
      if (maneuver.warrior === "adrenaline" && !canDeclareAdrenaline(runtime)) continue;
      if (maneuver.warrior === "dissonanceShot" && runtime.snapshot.attackKind !== "rangedPhysical") continue;
      if (maneuver.warrior === "rend" && runtime.snapshot.attackKind !== "melee") continue;
      if (maneuver.warrior === "devilPunishment")
      {
        const profile = selectDefaultOffense(runtime.snapshot);
        if (!profile) continue;
        const current = effectiveOffense(profile, activeBuffProfiles(runtime, runtime.snapshot.attackKind));
        if (!selectDevilDamageDie(current, runtime.snapshot.devilPool)) continue;
      }
      if (isReactiveManeuver(maneuver) || maneuver.warrior === "preciseStrike" || maneuver.warrior === "sweepingStrike") continue;
      if ((maneuver.warrior === "shieldAttack" || maneuver.warrior === "tailTuck") && runtime.snapshot.usesShield !== true) continue;
      if ((maneuver.warrior === "piercingStrike" || maneuver.warrior === "shieldAttack") && runtime.snapshot.attackKind !== "melee") continue;
      if ((maneuver.warrior === "knightlyMove" || maneuver.warrior === "chessSwap") && !knightWeapon(runtime)) continue;
      if (maneuver.warrior !== "wingSpread" && maneuver.warrior !== "adrenaline" && !hasPhysicalAttack(runtime)) continue;
      const marker = maneuver.warrior;
      if (isAssassinAttack(marker))
      {
        const base = selectDefaultOffense(runtime.snapshot);
        if (!base || !canUseAssassinAttack(
          effectiveOffense(base, activeBuffProfiles(runtime, runtime.snapshot.attackKind)), marker, runtime.snapshot.assassinDice,
        )) continue;
      }
      if (isAttributeBlow(marker) && runtime.snapshot.attackKind !== "melee") continue;
      if (isWarriorMelee(marker) && !canUseWarriorMelee(runtime, marker)) continue;
      if (isDuelContest(marker) && !canUseDuelContest(runtime.snapshot, marker, opponent?.snapshot)) continue;
      if (marker === "sureShot" || marker === "steadyShot" || isWarriorShot(marker))
      {
        const precision = effectivePrecision(runtime.snapshot.precision, activeBuffProfiles(runtime, "rangedPhysical"));
        if (runtime.snapshot.attackKind !== "rangedPhysical" ||
          !canUseShotManeuver(marker, precision.grade, maneuver.grade, runtime.snapshot))
          continue;
      }
      if ((marker === "sureBlow" || marker === "cleave" || marker === "feint" || marker === "trickKick")
        && runtime.snapshot.attackKind !== "melee") continue;
      if (marker === "relentlessBlows" && (!opponent || !canUseRelentlessBlows(runtime, opponent))) continue;
      if (marker === "sureBlow" && !canChooseSureBlow(runtime, opponent)) continue;
      if (marker === "instinctiveAttack" && estimatedInstinctiveAttackGain(runtime, opponent, maneuver.grade) === undefined) continue;
      if ((marker === "echo" || marker === "zeal") && !hasDamageDie(runtime)) continue;
      if (maneuver.warrior === "revenge" && (!opponent || !runtime.hurtBy?.has(opponent.snapshot.id))) continue;
    }
    if (runtime.snapshot.attackKind !== "melee"
      && maneuver.effects.some(e => e.type === "roll" && e.modifier === "meleeDamage")) continue;
    if (!isReactiveManeuver(maneuver) && canManeuver(runtime, maneuver))
    {
      actions.push({ kind: "maneuver", maneuver });
    }
  }
  return actions;
}

// Eligibility at declaration. A later reaction may still remove the chosen die.
function hasDamageDie(runtime: CombatantRuntime): boolean
{
  if (runtime.rollMods.some(m => m.modifier === "extraDie" ||
    (runtime.snapshot.attackKind === "melee" && m.modifier === "meleeDamage" && m.grade))) return true;
  const base = selectDefaultOffense(runtime.snapshot);
  if (!base) return false;
  const current = effectiveOffense(base, activeBuffProfiles(runtime, runtime.snapshot.attackKind));
  return [current.leadingWeapon, current.secondaryWeapon, current.damageBonus, current.additionalDamageBonus]
    .some(pool => pool && pool.amount > 0 && pool.grade > 0);
}

function hasPhysicalAttack(runtime: CombatantRuntime): boolean
{
  return runtime.snapshot.attackKind !== "rangedMagic" && runtime.snapshot.offenses.length > 0
    && !!availableAttack(runtime);
}

/** Offered to the attacker, never to the defender as a reaction. Charge only an actual reroll. */
export function availableRerolls(runtime: CombatantRuntime): Extract<Action, { kind: "maneuver" }>[]
{
  if (!hasPhysicalAttack(runtime) || isStaggered(runtime) || isActionForbidden(runtime, "maneuvers")) return [];
  return runtime.snapshot.maneuvers
    .filter(m => m.warrior === "preciseStrike" && canManeuver(runtime, m))
    .map(maneuver => ({ kind: "maneuver", maneuver }));
}

/** Whether a `forbidAction` ban currently locks this kind of action. */
export function isActionForbidden(runtime: CombatantRuntime, action: ForbiddenActionKind): boolean
{
  return runtime.forbiddenActions.some(ban => ban.action === action && modeApplies(runtime, ban));
}

/**
 * Whether a tag ban currently blocks something carrying `tags`.
 *
 * Comparison is case-insensitive and trimmed, because the ban text comes from a
 * description ("defensywne") while the tags come from the library's own tag
 * list — the two are authored by hand, at different times.
 */
export function isTagForbidden(runtime: CombatantRuntime, tags: string[] | undefined, scope: "maneuvers" | "stances"): boolean
{
  if (!tags || tags.length === 0 || runtime.forbiddenTags.length === 0) return false;

  return runtime.forbiddenTags.some(ban => modeApplies(runtime, ban) && matchesTagBan(tags, ban, scope));
}

/** A direct damage effect is not necessarily a shot. The reflex bonus requires a physical ranged attack. */
export type ReactionWindow = DamageType | "shot";

/** These defenses may be declared early even if this hit does not use their layer. */
export function reactionDefenseApplies(maneuver: ManeuverDefinition, window: ReactionWindow): boolean
{
  if (maneuver.warrior === "survivalInstinct" || maneuver.warrior === "elusiveness" || maneuver.warrior === "secretGuard") return window === "zwyczajne";
  if (maneuver.warrior === "powerParry" || maneuver.warrior === "cunningMove" || maneuver.warrior === "gloveGuard" ||
    maneuver.warrior === "falseFeint")
    return window === "shot" || !bypassesDefense(window);
  return true;
}

export function availableReactiveManeuvers(
  runtime: CombatantRuntime, window?: ReactionWindow, unarmed = false, attackRoll = false, legacyReactionWindows = false,
  sixthSenseAvailable = false,
): Action[]
{
  // Zakaz manewrów obejmuje też reakcje — „nie można używać manewrów" nie ma
  // wyjątku dla natychmiastowych, a to one są zwykle najcenniejsze.
  if (!canAct(runtime) || isStaggered(runtime) || isActionForbidden(runtime, "maneuvers")) return [];

  const actions: Action[] = [];
  for (const maneuver of runtime.snapshot.maneuvers)
  {
    if (maneuver.warrior === "sixthSense" && (!sixthSenseAvailable || !attackRoll ||
      (window !== "zwyczajne" && window !== "shot"))) continue;
    if (maneuver.warrior === "nimbleFeint" && (!attackRoll || !unarmed || window !== "zwyczajne")) continue;
    if ((maneuver.warrior === "antiZeal" || maneuver.warrior === "strikeDeflection") &&
      (!attackRoll || (window !== "zwyczajne" && window !== "shot"))) continue;
    if (maneuver.warrior === "antiCleave" && window && !canAntiCleave(window)) continue;
    if (maneuver.warrior === "flash" && !canFlash(runtime)) continue;
    if (maneuver.warrior === "bansheeCry" && isActionForbidden(runtime, "attack")) continue;
    if (maneuver.warrior === "devilAegis" && (!attackRoll || !(runtime.resources.essence >= DEVIL_AEGIS_COST))) continue;
    if (maneuver.warrior === "vampireBarrier" && window && window !== "shot" && bypassesBarrier(window)) continue;
    if (maneuver.warrior === "boxerGuard" && (!unarmed || window !== "zwyczajne" ||
      martialValue(effectiveSkills(runtime.snapshot.skills, activeBuffProfiles(runtime)).attributes.martialArt) <= 0)) continue;
    if (legacyReactionWindows && window && !reactionDefenseApplies(maneuver, window)) continue;
    if (maneuver.warrior === "powerParry" && powerParryValue(runtime) <= 0) continue;
    if (maneuver.warrior === "gloveGuard" && gloveGuardReduction(runtime) <= 0) continue;
    if (maneuver.warrior === "cunningMove" && cunningValue(runtime) <= 0) continue;
    if (maneuver.warrior === "steelClad" && !canTradeArmor(runtime)) continue;
    if (maneuver.warrior === "suddenCover")
    {
      if (runtime.snapshot.usesShield !== true) continue;
      if (window && window !== "shot" && window !== "zwyczajne" && window !== "blokowane") continue;
    }
    if (maneuver.warrior === "guard" && window && window !== "zwyczajne") continue;
    if (isReactiveManeuver(maneuver) && canManeuver(runtime, maneuver))
    {
      actions.push({ kind: "maneuver", maneuver });
    }
  }
  return actions;
}

type SpellAction = Extract<Action, { kind: "spell" }>;

export function availableSpells(runtime: CombatantRuntime): SpellAction[]
{
  if (!canAct(runtime) || isActionForbidden(runtime, "spells") || isActionForbidden(runtime, "attack")) return [];
  const actions: SpellAction[] = [];
  for (const spell of runtime.snapshot.spells)
  {
    // A standard Lab spell includes a power attack. The sheet may register
    // both parts separately, but the Lab must not roll that attack twice.
    if (spell.castTime === "Standardowa" && !canUseCombatAction({ kind: "powerAttack" }, runtime.actions)) continue;
    const action = { kind: "spell", spell } as const;
    if (runtime.resources.essence >= spell.costEssence && canUseCombatAction(actionCost(runtime, action), runtime.actions))
      actions.push(action);
  }
  return actions;
}

export function canEnterStance(runtime: CombatantRuntime, stance: SnapshotMode, other?: ActiveMode): boolean
{
  if (runtime.stanceLock || !canAct(runtime) || isStaggered(runtime) || stance.review?.support === "manual" ||
    isActionForbidden(runtime, "stanceChange") || isTagForbidden(runtime, stance.tags, "stances")) return false;
  if (!other) return true;
  if (other.mode.name === stance.name) return false;
  const candidate = projectedStance(runtime, stance);
  return !!activeModeEffects(candidate).length && !stanceExcludes(candidate, other.mode) && !stanceExcludes(other, stance);
}

/** Fixed declarations do not opt into a repertoire. A reserved entry stays free until Perfekcja. */
export function availableStanceChanges(runtime: CombatantRuntime, secondary = false): Action[]
{
  const { stanceOptions, perfectionStance } = runtime.snapshot;
  if (!stanceOptions?.length || (secondary && !runtime.perfection)) return [];
  const other = secondary ? runtime.activeStance : runtime.secondaryStance;
  const reserved = !secondary && !other && runtime.snapshot.maneuvers.some(m => m.warrior === "perfection")
    ? perfectionStance?.name : undefined;
  const current = (secondary ? runtime.secondaryStance : runtime.activeStance)?.mode.name;
  const repertoire = secondary && perfectionStance && !stanceOptions.some(mode => mode.name === perfectionStance.name)
    ? [...stanceOptions, perfectionStance] : stanceOptions;
  return repertoire
    .filter(stance => stance.name !== current && stance.name !== reserved && canEnterStance(runtime, stance, other))
    .map((stance): Action => ({ kind: "stanceChange", stance }));
}

export function availableAttack(runtime: CombatantRuntime): Extract<Action, { kind: "attack" | "ranged" }> | undefined
{
  if (!canAct(runtime) || isActionForbidden(runtime, "attack")) return;
  if (runtime.snapshot.attackKind === "rangedPhysical" && runtime.reloadTurns) return;
  const action = runtime.snapshot.attackKind === "melee" ? { kind: "attack" } as const : { kind: "ranged" } as const;
  if (canUseCombatAction(actionCost(runtime, action), runtime.actions)) return action;
}

export function availableActions(runtime: CombatantRuntime, opponent?: CombatantRuntime): Action[]
{
  const attack = availableAttack(runtime);
  return [...(attack ? [attack] : []), ...availableProactiveManeuvers(runtime, opponent),
    ...availableReactiveManeuvers(runtime).filter(a => a.kind !== "maneuver" || !beforeAttackManeuver(a.maneuver)),
    ...availableSpells(runtime)];
}

export function recordAction(runtime: CombatantRuntime, action: Action): void
{
  if (action.kind === "ranged" && runtime.snapshot.attackKind === "rangedPhysical" && runtime.snapshot.reloadAfterShot)
    runtime.reloadTurns = 2;
  if (action.kind === "pass" || action.kind === "stanceChange") return;
  if (action.kind === "maneuver" && action.maneuver.warrior === "devilAegis")
  {
    if (!(runtime.resources.essence >= DEVIL_AEGIS_COST)) throw new Error("Insufficient essence for Diabelska Egida.");
    runtime.resources.essence -= DEVIL_AEGIS_COST;
  }
  runtime.actions.push(actionCost(runtime, action));
  if (action.kind === "spell")
  {
    runtime.resources.essence -= action.spell.costEssence;
    // The damage spell resolves its own power attack, not a second attack roll.
    if (action.spell.castTime === "Standardowa") runtime.actions.push({ kind: "powerAttack" });
  }
}

/** A reaction in either turn consumes the same round's allowance. */
export function endRoundLedger(runtime: CombatantRuntime): void
{
  runtime.actions.push("end");
  runtime.rollMods = [];
}
