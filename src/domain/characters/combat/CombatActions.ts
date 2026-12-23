import type { CastTime, EndTurn } from "@/domain/characters/Castable";

type AttackAction = { kind: "attack" | "powerAttack" };
type CastableCost = { kind: "maneuver" | "spell"; castTime: CastTime };

export type CombatActionCost = AttackAction | CastableCost;
export type CombatCastableAction = CastableCost & { id: string; cooldown?: number };
export type CombatAction = AttackAction | CombatCastableAction;
export type CombatActionHistory = readonly (CombatAction | EndTurn)[];

export function actionCostLabel(action: CombatActionCost): string
{
  if (!("castTime" in action)) return "Standardowa";
  if (action.castTime === "Natychmiastowa")
    return action.kind === "maneuver" ? "Natychmiastowa fizyczna" : "Natychmiastowa magiczna";
  return action.castTime;
}

export function canSpendCombatAction(next: CombatActionCost, currentRound: readonly CombatActionCost[]): boolean
{
  return currentRound.every(used => actionsCanShareRound(used, next));
}

function actionsCanShareRound(first: CombatActionCost, second: CombatActionCost): boolean
{
  if ("castTime" in first && first.castTime === "Nadnatychmiastowa")
  {
    return !("castTime" in second && second.castTime === "Nadnatychmiastowa");
  }
  if ("castTime" in second && second.castTime === "Nadnatychmiastowa") return true;
  if (("castTime" in first && first.castTime === "Pełnorundowa")
    || ("castTime" in second && second.castTime === "Pełnorundowa")) return false;

  if ("castTime" in first && "castTime" in second)
  {
    if (first.castTime !== second.castTime) return true;
    return first.castTime === "Natychmiastowa" && first.kind !== second.kind;
  }
  if ("castTime" in first) return canCombineWithAttack(first, second.kind);
  if ("castTime" in second) return canCombineWithAttack(second, first.kind);
  return false;
}

function canCombineWithAttack(castable: CastableCost, attack: CombatActionCost["kind"]): boolean
{
  return castable.castTime !== "Standardowa"
    || (attack === "attack" ? castable.kind === "maneuver" : castable.kind === "spell");
}

export function currentRoundActions(history: CombatActionHistory): CombatAction[]
{
  return history.slice(history.lastIndexOf("end") + 1).filter(action => action !== "end");
}

export function canUseCombatAction(next: CombatAction, history: CombatActionHistory): boolean
{
  if (!canSpendCombatAction(next, currentRoundActions(history))) return false;
  if (!("id" in next)) return true;

  const lastUse = history.findLastIndex(action =>
    action !== "end" && "id" in action && action.kind === next.kind && action.id === next.id);
  if (lastUse < 0) return true;
  if (!next.cooldown) return false;

  const completedRounds = history.slice(lastUse + 1).filter(action => action === "end").length;
  return completedRounds >= next.cooldown;
}
