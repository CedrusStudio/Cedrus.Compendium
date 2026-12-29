import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { changeRoundDefense } from "./attributeBlows";
import { effectiveSkills } from "./buffs";
import { activeBuffProfiles, type CombatantRuntime } from "./CombatState";

export type GloveGuardTrait = "strength" | "dexterity";
export type GloveGuardReceipt = { trait: GloveGuardTrait; reduction: number };
export type GatherStrengthReceipt = { maneuverId: string; rounds: number; damage: number };

function effectiveTrait(actor: CombatantRuntime, trait: GloveGuardTrait): number
{
  const { value, bonus } = effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor)).characteristics[trait];
  return value + bonus;
}

export function gloveGuardReduction(actor: CombatantRuntime): number
{
  const trait = actor.snapshot.gloveGuard;
  return trait ? Math.max(0, effectiveTrait(actor, trait)) : 0;
}

/** Add capacity to the existing general reduction pool for the current round. */
export function applyGloveGuard(actor: CombatantRuntime): GloveGuardReceipt | undefined
{
  const trait = actor.snapshot.gloveGuard;
  if (!trait) return;
  const reduction = gloveGuardReduction(actor);
  if (reduction) changeRoundDefense(actor, reduction);
  return { trait, reduction };
}

export function gatherStrengthRounds(actor: CombatantRuntime): number
{
  return Math.max(0, Math.floor(effectiveTrait(actor, "strength")));
}

/** Prepare the receipt before the attached attack so the hit gets the bonus. */
export function prepareGatherStrength(
  actor: CombatantRuntime, supplement?: ManeuverDefinition,
): GatherStrengthReceipt | undefined
{
  if (actor.gatherStrength) return actor.gatherStrength;
  if (supplement?.warrior !== "gatherStrength") return;
  const rounds = gatherStrengthRounds(actor);
  if (rounds > 0) return { maneuverId: supplement.id, rounds, damage: 1 };
}

/** The next round begins before either participant can act or react. */
export function tickGatherStrength(actor: CombatantRuntime): void
{
  const active = actor.gatherStrength;
  if (active) actor.gatherStrength = active.rounds > 1 ? { ...active, rounds: active.rounds - 1 } : undefined;
}
