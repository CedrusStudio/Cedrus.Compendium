import { selectDefaultDefense, selectDefaultOffense, type CombatantSnapshot } from "../../engine/CombatantSnapshot";
import { DEVIL_AEGIS_COST } from "../../engine/restoredRules";
import { maneuverOmission } from "../../engine/ruleCoverage";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { getEffectPlugin } from "../../plugins/registry";
import { flattenEffects } from "../../effects/Effect";
import { canApplyStatEffect } from "../../effects/statBuff";
import { validateManeuvers } from "../../validation/rulesValidator";

export type VariantChange =
  | { kind: "archetype"; replacement: CombatantSnapshot }
  | { kind: "damage" | "protection"; delta: number }
  | { kind: "maneuvers"; firstId: string; secondId: string };

/** Exclude fixed incompatibilities. The duel still owns contextual eligibility and choices. */
export function comparisonManeuvers(subject: CombatantSnapshot): ManeuverDefinition[]
{
  const invalid = new Set(validateManeuvers(subject.maneuvers, {
    buffProfileIds: new Set(subject.buffProfiles.map(profile => profile.id)),
  }).filter(issue => issue.severity === "error").map(issue => issue.maneuverId));

  const ids = subject.maneuvers.map(maneuver => maneuver.id);
  // The shared usage ledger identifies moves by their displayed name.
  const names = subject.maneuvers.map(maneuver => maneuver.name);

  return subject.maneuvers.filter((maneuver, index) =>
    ids.indexOf(maneuver.id) === index && ids.lastIndexOf(maneuver.id) === index &&
    !!maneuver.name.trim() && names.indexOf(maneuver.name) === index && names.lastIndexOf(maneuver.name) === index &&
    maneuver.warrior !== "sweepingStrike" &&
    !flattenEffects(maneuver.effects).some(effect => effect.type === "push" || effect.type === "pull"
      || (effect.type === "custom" && !getEffectPlugin(effect.effectType))) &&
    !maneuverOmission(maneuver, subject) &&
    !invalid.has(maneuver.id) &&
    Number.isFinite(maneuver.price) && maneuver.price >= 0 &&
    maneuver.hardRequirements.length === 0 &&
    (maneuver.warrior === "devilAegis" ? maneuver.cost.essence === DEVIL_AEGIS_COST : !maneuver.cost.essence) &&
    (subject.attackKind === "melee" ||
      !maneuver.effects.some(effect => effect.type === "roll" && effect.modifier === "meleeDamage")) &&
    (!!maneuver.warrior || maneuver.effects.some(effect =>
      effect.type !== "stat" || canApplyStatEffect(effect, subject.usesShield))));
}

/** Require distinct, equal-price choices that leave Aegis with an essence source. */
export function canCompareManeuverPair(
  subject: CombatantSnapshot, first: ManeuverDefinition, second: ManeuverDefinition,
): boolean
{
  if (first.id === second.id || first.price !== second.price) return false;
  const aegis = first.warrior === "devilAegis" ? first : second;
  if (aegis.warrior !== "devilAegis") return true;

  const removed = first === aegis ? second : first;
  return !maneuverOmission(aegis, { ...subject, maneuvers: subject.maneuvers.filter(maneuver => maneuver.id !== removed.id) });
}

/** Change only copies of the focal slot. Its key is stable across both variants. */
export function buildVariants(subject: CombatantSnapshot, change: VariantChange, legacy = false): [CombatantSnapshot, CombatantSnapshot]
{
  const baseline = structuredClone(subject);
  if (change.kind === "archetype")
  {
    const replacement = structuredClone(change.replacement);
    return [baseline, { ...replacement, id: subject.id, sourceCharacterId: replacement.sourceCharacterId ?? replacement.id }];
  }

  const variant = structuredClone(subject);
  if (change.kind === "maneuvers")
  {
    const eligible = comparisonManeuvers(subject);
    const first = eligible.find(maneuver => maneuver.id === change.firstId);
    const second = eligible.find(maneuver => maneuver.id === change.secondId);
    if (!first || !second || first.id === second.id || first.price !== second.price)
      throw new Error("Wybierz dwa dostępne manewry o tej samej cenie zakupu.");
    if (!legacy && !canCompareManeuverPair(subject, first, second))
      throw new Error("Diabelska Egida wymaga źródła esencji także po usunięciu drugiego manewru.");
    baseline.maneuvers = baseline.maneuvers.filter(maneuver => maneuver.id !== second.id);
    variant.maneuvers = variant.maneuvers.filter(maneuver => maneuver.id !== first.id);
    return [baseline, variant];
  }

  if (!Number.isSafeInteger(change.delta))
    throw new Error("Zmiana musi być liczbą całkowitą.");
  if (change.kind === "damage")
  {
    const offense = selectDefaultOffense(variant);
    if (!offense || variant.attackKind === "rangedMagic")
      throw new Error("Zmiana obrażeń wymaga fizycznego profilu ataku.");
    // This pool carries a flat bonus even when immunity removes all dice.
    offense.damageBonus.bonus += change.delta;
  }
  else
  {
    const defense = selectDefaultDefense(variant);
    if (!defense)
      throw new Error("Zmiana ochrony wymaga profilu obrony.");
    if (defense.protection + change.delta < 0)
      throw new Error("Ochrona pancerza nie może spaść poniżej zera.");
    defense.protection += change.delta;
  }
  return [baseline, variant];
}
