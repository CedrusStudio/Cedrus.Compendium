import { applyStaggerToOffense } from "@/domain/characters/combat/Offense";
import type { Maneuver } from "@/domain/characters/combat/Maneuver";
import { toManeuverDefinition, type ManeuverDefinition } from "../effects/ManeuverDefinition";
import type { Effect, RollModifierEffect } from "../effects/Effect";
import { selectDefaultOffense } from "./CombatantSnapshot";
import { activeBuffProfiles, isStaggered, type CombatantRuntime } from "./CombatState";
import { defenseForHit, effectiveOffense } from "./buffs";
import { applyImmunity } from "./rollOffense";

export function isGraspingClaws(maneuver: Maneuver): boolean
{
  return maneuver.name === "Chwytne Szpony" && prepareClaws(toManeuverDefinition(maneuver), true).effects.some(usesClaws);
}

/** Only replace the reviewed W1 projection, never a custom action or an explicit exclusion. */
export function prepareClaws(maneuver: ManeuverDefinition, declared: boolean): ManeuverDefinition
{
  if (maneuver.name !== "Chwytne Szpony" || maneuver.simulatable === false) return maneuver;
  const [effect] = maneuver.effects;
  if (maneuver.effects.length !== 1 || effect?.type !== "damage" || effect.damageType !== "zwyczajne" ||
    effect.damage.amount !== 0 || effect.damage.grade !== 0 || effect.damage.bonus !== 1 ||
    effect.damage.isPhantom || effect.damage.gradeFromStat) return maneuver;

  const original = maneuver.grade === 1 && maneuver.castTime === "Standardowa" && maneuver.cooldown === 3 &&
    maneuver.description.trim().replace(/\s+/g, " ") === "Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.";
  if (!original || !declared)
    return {
      ...maneuver, effects: [], simulatable: false,
      unsupportedReason: original
        ? "Wybierz profil walki wręcz i potwierdź użycie szponów. Pominięto stare osobne trafienie za 1."
        : "Treść, czas lub odnowienie Chwytnych Szponów wymagają ponownego sprawdzenia.",
    };
  return { ...maneuver, effects: [{ type: "roll", modifier: "meleeDamage", profileDice: "claws" }] };
}

/** Count the selected pools only. Transient offense dice and queued roll modifiers are excluded. */
function countProfileDice(owner: CombatantRuntime, other: CombatantRuntime): number
{
  if (!owner.legacyW16 && owner.snapshot.attackKind === "rangedMagic") return 0;
  const profile = selectDefaultOffense(owner.snapshot);
  if (!profile) return 0;
  // Rank and bonus changes can change which weapon die is lost to stagger.
  // Limit each pool to its profile size before removal so added dice never buy protection.
  const current = effectiveOffense(profile, activeBuffProfiles(owner, owner.snapshot.attackKind));
  if (current !== profile)
  {
    for (const key of ["leadingWeapon", "secondaryWeapon", "damageBonus", "additionalDamageBonus"] as const)
    {
      const pool = current[key];
      if (pool) pool.amount = Math.min(pool.amount, profile[key]?.amount ?? 0);
    }
  }
  const adjusted = isStaggered(owner) ? applyStaggerToOffense(current) : current;
  const defense = defenseForHit(other.snapshot, activeBuffProfiles(other), isStaggered(other));
  const pools = applyImmunity(adjusted, defense?.immunity ?? 0);
  return pools.leadingWeapon.amount + (pools.secondaryWeapon?.amount ?? 0)
    + pools.damageBonus.amount + (pools.additionalDamageBonus?.amount ?? 0);
}

export function clawsDice(self: CombatantRuntime, opponent: CombatantRuntime)
{
  return { own: countProfileDice(self, opponent), opponent: countProfileDice(opponent, self) };
}

export function usesClaws(effect: Effect): effect is RollModifierEffect & { profileDice: "claws" }
{
  return effect.type === "roll" && effect.modifier === "meleeDamage" && effect.profileDice === "claws";
}

/** Policy estimates use the same formula as the final roll, before the opponent reacts. */
export function estimatedEffects(self: CombatantRuntime, opponent: CombatantRuntime, effects: Effect[]): Effect[]
{
  if (!effects.some(usesClaws)) return effects;
  const dice = clawsDice(self, opponent);
  return effects.map(effect => usesClaws(effect) ? { ...effect, bonus: dice.own + dice.opponent } : effect);
}
