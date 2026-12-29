import { beforeAttackManeuver, isReactiveManeuver, type Action } from "../actionEconomy";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import type { ActionContext } from "./policy";

export type DecisionPhase = "stance" | "maneuver" | "attack" | "reaction" | "beforeAttack" | "beforeMelee" | "reroll";

/** Successful matching reactions still consume the step. Unavailable dual-use maneuvers wait for their own turn. */
export function scriptedManeuverPhase(maneuver: ManeuverDefinition): DecisionPhase
{
  if (beforeAttackManeuver(maneuver)) return "beforeAttack";
  if (maneuver.warrior === "trickKick") return "beforeMelee";
  if (maneuver.warrior === "preciseStrike") return "reroll";
  return isReactiveManeuver(maneuver) ? "reaction" : "maneuver";
}

export function decisionPhase(available: Action[], context?: ActionContext): DecisionPhase
{
  if (context?.kind === "reaction" || context?.kind === "shotReaction") return "reaction";
  if (context?.kind === "beforeAttack") return "beforeAttack";
  if (context?.kind === "beforeMelee") return "beforeMelee";
  if (context?.kind === "maneuverChoice") return "maneuver";
  if (context?.kind === "stanceChoice") return "stance";
  if (available.some(a => a.kind === "stanceChange")) return "stance";
  if (available.some(a => a.kind === "maneuver" && a.maneuver.warrior === "preciseStrike")) return "reroll";
  return available.some(a => a.kind === "maneuver") ? "maneuver" : "attack";
}
