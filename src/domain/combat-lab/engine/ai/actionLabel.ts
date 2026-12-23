import type { Action } from "../actionEconomy";

export function actionLabel(action: Action): string
{
  if (action.kind === "maneuver") return action.maneuver.name;
  if (action.kind === "spell") return action.spell.name;
  if (action.kind === "stanceChange") return action.stance.name;
  if (action.kind === "pass") return "zachowanie obecnej postawy lub wolnej akcji";
  return action.kind === "attack" ? "zwykły atak" : "atak dystansowy";
}
