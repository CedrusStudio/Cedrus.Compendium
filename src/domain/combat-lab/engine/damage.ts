/**
 * Damage application against a combatant's barrier + hp pools, plus the
 * defensive reduction model.
 *
 * RULES (source of truth: /rulebook → public/data/rulebook/system-walki.json,
 * sekcja "Defensywa"; see the plan, "Reguły walki z podręcznika"):
 *   - The damage CATEGORY (`DamageType`) selects which reduction layers apply:
 *     zwyczajne→full, blokowane→block, bezpośrednie→direct. śmiertelne /
 *     nieuchronne ignore resistance and reduction entirely.
 *   - Odporność (`resistance`) is subtracted first, for the first six eligible
 *     sources in a round. Excess goes to the remaining reduction layers.
 *   - Redukcja is spent in layer order. Excess goes to barrier, then HP.
 *   - śmiertelne additionally bypasses the barrier (np. trucizna).
 *   - Niewrażliwość (`immunity`) is NOT handled here: it removes attacker dice
 *     at attack-composition time (see rollOffense / resolveAttack).
 * All floored at 0.
 *
 * A single-source calculation can omit the round ledger.
 */

import type { Defense } from "@/domain/characters/combat/Defense";
import { resolveDamageReduction, type RoundDefense } from "@/domain/characters/combat/DefenseResolution";
import { splitHealthDamage } from "@/domain/characters/combat/Health";
import { effectiveMaxHp, type CombatantRuntime } from "@/domain/combat-lab/engine/CombatState";
import type { DamageType } from "@/domain/combat-lab/effects/Effect";

export {
  bypassesBarrier,
  bypassesDefense,
  createRoundDefense,
  halveGuards,
  reductionModeFor,
  resolveDamageReduction,
  type RoundDefense,
} from "@/domain/characters/combat/DefenseResolution";

/**
 * Apply damage multipliers (procent / mnożnik) to a post-reduction amount. Each
 * multiplier is folded sequentially with its own rounding; multipliers of the
 * same target thus compound. Default rounding is "up" (podręcznik). Floored ≥ 0.
 */
export function applyDamageMultipliers(
  amount: number,
  multipliers: { factor: number; rounding: "up" | "down" | "nearest" }[],
): number
{
  let value = amount;
  for (const m of multipliers)
  {
    const scaled = value * m.factor;
    value = m.rounding === "down" ? Math.floor(scaled) : m.rounding === "nearest" ? Math.round(scaled) : Math.ceil(scaled);
  }
  return Math.max(0, value);
}

/** Reduce one source of damage. Supplying a ledger consumes the current round's defense. */
export function reduceDamage(
  raw: number,
  defense: Defense | undefined,
  damageType: DamageType,
  defenseSpent?: RoundDefense,
): number
{
  return resolveDamageReduction(raw, defense, damageType, defenseSpent).dealt;
}

/**
 * Subtract damage from a runtime, consuming the barrier pool first (unless
 * bypassed), then hp. Mutates the runtime and returns the hp remaining.
 */
export function dealDamage(runtime: CombatantRuntime, amount: number, bypassBarrier = false, sourceId?: string): number
{
  const damage = splitHealthDamage(amount, runtime.barrier, bypassBarrier);
  runtime.barrier -= damage.barrierLoss;
  if (runtime.temporaryBarrier && damage.barrierLoss)
    runtime.temporaryBarrier = Math.max(0, runtime.temporaryBarrier - damage.barrierLoss);
  runtime.currentHp -= damage.hpLoss;
  // Only an actual wound can unlock Odwet. A second wound refreshes the same opportunity.
  if (damage.hpLoss > 0 && sourceId && sourceId !== runtime.snapshot.id &&
    runtime.snapshot.maneuvers.some(m => m.warrior === "revenge"))
    (runtime.hurtBy ??= new Set<string>()).add(sourceId);
  return runtime.currentHp;
}

/** Heal a runtime up to its max hp. Mutates and returns the new hp. */
export function healDamage(runtime: CombatantRuntime, amount: number): number
{
  runtime.currentHp = Math.min(effectiveMaxHp(runtime), runtime.currentHp + Math.max(0, Math.round(amount)));
  if (runtime.currentHp > 0) runtime.roundsDowned = 0;
  return runtime.currentHp;
}
