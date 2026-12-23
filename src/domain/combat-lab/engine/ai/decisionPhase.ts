import type { Action } from "../actionEconomy";
import type { ActionContext } from "./policy";

export type DecisionPhase = "stance" | "maneuver" | "attack" | "reaction" | "beforeMelee" | "reroll";

export function decisionPhase(available: Action[], context?: ActionContext): DecisionPhase
{
  if (context?.kind === "reaction" || context?.kind === "shotReaction") return "reaction";
  if (context?.kind === "beforeMelee") return "beforeMelee";
  if (context?.kind === "maneuverChoice") return "maneuver";
  if (available.some(a => a.kind === "stanceChange")) return "stance";
  if (available.some(a => a.kind === "maneuver" && a.maneuver.warrior === "preciseStrike")) return "reroll";
  return available.some(a => a.kind === "maneuver") ? "maneuver" : "attack";
}
