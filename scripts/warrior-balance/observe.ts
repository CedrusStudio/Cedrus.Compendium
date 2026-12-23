import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { study } from "./scenario";

/** Specific to a no-healing, no-barrier duel. Record losses even when the subject loses. */
export function observe(log: CombatLog)
{
  const events = log.events;
  const start = events[0];
  const initiative = events[1];
  const end = events.at(-1);
  if (start?.kind !== "combatStart" || start.seed !== log.seed ||
    start.combatants.length !== 2 || !["focal", "opponent"].every(id => start.combatants.some(c => c.id === id && c.maxHp === study.hp)) ||
    initiative?.kind !== "initiative" || end?.kind !== "combatEnd" ||
    end.rounds < 1 || end.rounds > study.rounds)
    throw new Error("Missing W6 combat boundary");
  const order = initiative.order.map(item => item.id);
  if (order.length !== 2 || !order.includes("focal") || !order.includes("opponent"))
    throw new Error("Invalid W6 initiative");
  const hp = new Map(start.combatants.map(item => [item.id, item.maxHp]));
  let blows = 0;
  for (const event of events)
  {
    if (!("remainingHp" in event)) continue;
    if (event.kind !== "attack" || event.actorId !== order[blows % 2] || event.targetId !== order[1 - blows % 2] ||
      !Number.isSafeInteger(event.dealt) || hp.get(event.targetId)! - event.dealt !== event.remainingHp || event.dealt < 0 ||
      hp.get(event.actorId)! <= 0 || hp.get(event.targetId)! <= 0)
      throw new Error("Unexpected W6 health transition");
    hp.set(event.targetId, event.remainingHp);
    blows++;
  }
  const own = hp.get("focal")!;
  const enemy = hp.get("opponent")!;
  const knockout = own <= 0 || enemy <= 0;
  const winner = own === enemy ? null : own > enemy ? "focal" : "opponent";
  const eliminated = end.eliminations ?? [];
  if (end.winnerId !== winner || Math.ceil(blows / 2) !== end.rounds ||
    (knockout
      ? end.reason !== "knockout" || eliminated.length !== 1 || eliminated[0]!.targetId !== (own <= 0 ? "focal" : "opponent")
      : end.reason !== "timeout" || blows !== 2 * study.rounds || eliminated.length))
    throw new Error("Inconsistent W6 verdict");
  return {
    first: Number(order[0] === "focal"),
    outcome: knockout ? (enemy <= 0 ? "win" : "loss")
      : (own === enemy ? "draw" : own > enemy ? "pointsWin" : "pointsLoss"),
    hp: study.hp - Math.max(0, own),
    enemyHp: study.hp - Math.max(0, enemy),
    rounds: end.rounds,
  };
}
