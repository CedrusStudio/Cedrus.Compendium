/**
 * The machine-readable form of a maneuver: the existing `Maneuver` (name,
 * grade, castTime, cooldown, price, tags, text description) enriched with the
 * structured `effects` the engine interprets and hard, checkable requirements.
 *
 * Stored on the `Maneuver` Prisma model as `effects Json?` (see the
 * implementation plan, "Kamień węgielny") — old records simply have no effects
 * yet and are backfilled editorially.
 */

import type { Maneuver } from "@/domain/characters/combat/Maneuver";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import type { CastTime } from "@/domain/characters/Castable";

/**
 * A requirement the engine can actually check, as opposed to the human-authored
 * `structuredRequirements` on a Perk. Used to decide whether a combatant may use
 * the maneuver, and by the Rules Validator to detect unreachable maneuvers (no
 * character can ever satisfy them).
 */
export type MechanicalRequirement =
  | { kind: "weapon"; value: string }
  | { kind: "shield" }
  | { kind: "statusOnTarget"; value: string }
  | { kind: "statusOnSelf"; value: string }
  | { kind: "minStat"; stat: string; value: number };

/**
 * CombatActions.ts uses the maneuver's castTime to charge the shared round
 * budget. Optional resource costs are tracked separately.
 */
export type ActionCost =
{
  castTime: CastTime;
  essence?: number;
};

export type ManeuverDefinition = Maneuver &
{
  effects: Effect[];
  /** Reviewed snapshot-only rule. A raw catalog row cannot enable it directly. */
  warrior?: "revenge" | "guard" | "zeal" | "echo" | "preciseStrike"
    | "suddenCover" | "piercingStrike" | "secretGuard" | "sweepingStrike"
    | "knightlyMove" | "steelClad" | "shieldAttack" | "tailTuck" | "boxerGuard"
    | "sureBlow" | "sureShot" | "steadyShot" | "relentlessBlows" | "feint" | "trickKick" | "cleave" | "cunningMove"
    | import("../engine/profileRules").ProfileRule
    | import("../engine/duelRules").DuelRule
    | import("../engine/bestiaryRules").BestiaryRule
    | import("../engine/restoredRules").RestoredRule;
  hardRequirements: MechanicalRequirement[];
  cost: ActionCost;
};

/**
 * Lift a `Maneuver` into a `ManeuverDefinition`, deriving `cost` from its
 * `castTime`. Authored `effects` flow straight through; a maneuver explicitly
 * marked `simulatable === false` is retained for coverage reporting but excluded
 * from legal actions. Legacy maneuvers with no authored effects also get an
 * empty list.
 */
export function toManeuverDefinition(maneuver: Maneuver): ManeuverDefinition
{
  const effects = maneuver.simulatable === false ? [] : (maneuver.effects ?? []);

  const definition: ManeuverDefinition = {
    ...maneuver,
    effects,
    hardRequirements: [],
    cost: { castTime: maneuver.castTime },
  };
  // Never treat a quarantined, nonempty authored effect as an empty historical Jager hold.
  if (maneuver.name === "Jager" && maneuver.simulatable === false && maneuver.effects?.length)
    definition.unsupportedReason = "Definicja zawiera odrębne efekty i wymaga sprawdzenia.";
  delete definition.warrior;
  return definition;
}
