import type { Perk } from "../Perk";
import type { EventPerks } from "./complexRules";
import type { PerkEffect } from "./perkEffects";
import { m6EditorialWording } from "./m6EditorialWording";
import { acceptsPerkWording } from "./perkWording";

type Source = Pick<Perk, "name" | "description" | "grade">;
type ManualEffect = Extract<PerkEffect, { kind: "riposte" | "steelResistance" | "damagePerHealthLost" }>;

export const legacyCzyrakownikDescription = "Za każde 5 PŻ straty Czyrakownik zyskuje dodatkowo bonus 2 obrażeń do ataku.";

// Both the catalog compiler and the live sheet must recognize the same reviewed events.
export function manualCombatEffect({ name, description, grade }: Source): ManualEffect | undefined
{
  if (name === "Czyrakownik" && grade === 1)
  {
    const editorial = m6EditorialWording("Perk", name, grade);
    if (description === editorial?.m5 || description === editorial?.revised || description === legacyCzyrakownikDescription)
      return { kind: "damagePerHealthLost", application: "event", healthLostPerStep: 5, damagePerStep: 2, resolution: "manual" };
    return;
  }
  if (!acceptsPerkWording(name, grade, description)) return;
  if (name === "Riposta")
    return { kind: "riposte", application: "event", amount: grade, trigger: "loseForcedFencingContest", target: "sameOpponent",
      window: "nextOwnTurn", appliesTo: "eachLandedPhysicalAttack", stacking: "refresh", expiresOnLostTurn: true };
  if (name === "Stalowy Opór")
    return { kind: "steelResistance", application: "event", amount: grade, trigger: "winForcedStrengthContest", target: "sameOpponent",
      window: "nextAttackEligibleForReductionIncludingCurrent", order: "afterResistanceBeforeOtherReduction", stacking: "refresh", consumedOnMiss: true };
}

export function groupCombatPassives(perks: readonly Perk[], ranks: EventPerks)
{
  const remaining: Perk[] = [];
  const automatic: Perk[] = [];
  const reminders: Perk[] = [];
  for (const perk of perks)
  {
    const effect = manualCombatEffect(perk);
    if (effect?.kind === "damagePerHealthLost") reminders.push(perk);
    else if (effect && effect.amount === ranks[effect.kind]) continue; // Shown in the opponent reminder.
    else if (perk.name === "Cios za ciosem" && perk.grade === ranks.followUpStrike
      && acceptsPerkWording(perk.name, perk.grade, perk.description)) automatic.push(perk);
    else remaining.push(perk);
  }
  return { reminders, automatic, remaining };
}
