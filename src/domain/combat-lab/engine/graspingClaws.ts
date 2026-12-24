import { applyStaggerToOffense } from "@/domain/characters/combat/Offense";
import type { Maneuver } from "@/domain/characters/combat/Maneuver";
import { toManeuverDefinition, type ManeuverDefinition } from "../effects/ManeuverDefinition";
import { flattenEffects, type Effect, type RollModifierEffect } from "../effects/Effect";
import { selectDefaultOffense } from "./CombatantSnapshot";
import { activeBuffProfiles, isStaggered, type CombatantRuntime } from "./CombatState";
import { defenseForHit, effectiveOffense } from "./buffs";
import { applyImmunity } from "./rollOffense";
import { attackDefenseProfiles } from "./restoredReactions";

const originalClawsDescription = "Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.";
export const graspingClawsDescription =
  "Do ciosu szponami dodaj po 1 obrażeniu za każdą kość broni i obrażeń w aktualnych profilach obu stron. " +
  "Policz kości pozostałe po oszołomieniu i niewrażliwości. Uwzględnij kości widmowe. Pomiń kości dodane chwilowo.";

export function isGraspingClaws(maneuver: Maneuver): boolean
{
  return maneuver.name === "Chwytne Szpony" && prepareClaws(toManeuverDefinition(maneuver), true).effects.some(usesClaws);
}

const profileClawsRoll = { type: "roll", modifier: "meleeDamage", profileDice: "claws" } as const;

function clawWording(maneuver: ManeuverDefinition): string
{
  return maneuver.description.normalize("NFC").trim().replace(/\s+/g, " ");
}

function authoredClawWording(maneuver: ManeuverDefinition): boolean
{
  const requirements = maneuver.structuredRequirements ?? [];
  const [weapon] = requirements;
  return clawWording(maneuver) === graspingClawsDescription &&
    requirements.length === 1 && weapon?.kind === "ranked" &&
    weapon.group === "equipment" && weapon.targetKey === "weapon.szpony" && weapon.value === 1;
}

function reviewedClawsRank(maneuver: ManeuverDefinition): boolean
{
  return maneuver.name === "Chwytne Szpony" && maneuver.grade === 1 && maneuver.castTime === "Standardowa" &&
    maneuver.cooldown === 3 && maneuver.cost.castTime === "Standardowa" && maneuver.cost.essence == null &&
    !maneuver.hardRequirements.length &&
    (clawWording(maneuver) === originalClawsDescription || authoredClawWording(maneuver));
}

function hasClawRoll(maneuver: ManeuverDefinition): boolean
{
  const [effect] = maneuver.effects;
  return maneuver.effects.length === 1 && !!effect &&
    usesClaws(effect) && effect.grade === undefined && effect.bonus === undefined;
}

/** A historically projected effect is distinct from an authored catalog marker. */
export function isLegacyClawProjection(maneuver: ManeuverDefinition): boolean
{
  return typeof maneuver?.description === "string" && Array.isArray(maneuver.effects) &&
    !!maneuver.cost && Array.isArray(maneuver.hardRequirements) &&
    reviewedClawsRank(maneuver) && clawWording(maneuver) === originalClawsDescription && hasClawRoll(maneuver);
}

/** Activate the reviewed legacy or authored effect only on a declared claws profile. */
export function prepareClaws(maneuver: ManeuverDefinition, declared: boolean): ManeuverDefinition
{
  if (maneuver.simulatable === false) return maneuver;
  const [effect] = maneuver.effects;
  const legacy = maneuver.name === "Chwytne Szpony" && maneuver.effects.length === 1 &&
    effect?.type === "damage" && effect.damageType === "zwyczajne" && effect.damage.amount === 0 &&
    effect.damage.grade === 0 && effect.damage.bonus === 1 && !effect.damage.isPhantom && !effect.damage.gradeFromStat;
  if (!legacy && !flattenEffects(maneuver.effects).some(usesClaws)) return maneuver;

  const reviewed = reviewedClawsRank(maneuver) && (legacy || (hasClawRoll(maneuver) && authoredClawWording(maneuver)));
  if (!reviewed || !declared)
    return {
      ...maneuver, effects: [], simulatable: false,
      unsupportedReason: reviewed
        ? "Wybierz profil walki wręcz i potwierdź użycie szponów."
        : "Tożsamość rangi, opis lub mapowanie Chwytnych Szponów wymagają ponownego sprawdzenia.",
    };
  return legacy ? { ...maneuver, effects: [profileClawsRoll] } : maneuver;
}

/** Keep a saved marker tied to the same reviewed maneuver and selected physical profile. */
export function canApplyClawRoll(maneuver: ManeuverDefinition, actor: CombatantRuntime): boolean
{
  const { snapshot } = actor;
  return snapshot.attackKind === "melee" && !!snapshot.clawsOffenseId &&
    snapshot.clawsOffenseId === selectDefaultOffense(snapshot)?.id &&
    reviewedClawsRank(maneuver) && hasClawRoll(maneuver);
}

/** Count the selected pools only. Transient offense dice and queued roll modifiers are excluded. */
function countProfileDice(owner: CombatantRuntime, other: CombatantRuntime, aegisActive = false): number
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
  const defense = defenseForHit(other.snapshot, attackDefenseProfiles(other, aegisActive), isStaggered(other));
  const pools = applyImmunity(adjusted, defense?.immunity ?? 0);
  return pools.leadingWeapon.amount + (pools.secondaryWeapon?.amount ?? 0)
    + pools.damageBonus.amount + (pools.additionalDamageBonus?.amount ?? 0);
}

export function clawsDice(self: CombatantRuntime, opponent: CombatantRuntime, aegisActive = false)
{
  return { own: countProfileDice(self, opponent, aegisActive), opponent: countProfileDice(opponent, self) };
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
