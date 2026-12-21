import { createRng } from "@/domain/combat-lab/rng/Rng";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import type { DefenseTrace } from "@/domain/combat-lab/engine/defenseTrace";
import { observe as verdict } from "../warrior-balance/observe";
import { study, type Assignment } from "./scenario";

function verifyLayers(trace: DefenseTrace | undefined, raw: number, resistance: number, armor: number, prior: number)
{
  const after = raw - resistance;
  const parry = Math.min(8 - prior, after);
  const dodge = Math.min(8, after - parry);
  const protection = Math.min(armor, after - parry - dodge);
  if (!trace || trace.source !== (prior ? 2 : 1) || trace.resistance !== resistance ||
    trace.spent.parry !== parry || trace.spent.dodge !== dodge || trace.spent.armor !== protection ||
    trace.spent.unique || trace.spent.block || trace.criticalReduction || trace.barrierLoss)
    throw new Error("Unexpected W7 defense breakdown");
  return parry + dodge + protection;
}

// Reconstruct each expected pool from the seed. Compare the logged initiative, rerolls,
// critical flags and total per swing. The combat log does not expose individual weapon faces.
function expectedRolls(log: CombatLog, role: Assignment["role"])
{
  const rng = createRng(log.seed);
  const event = log.events[1];
  if (event?.kind !== "initiative") throw new Error("Missing W7 initiative");
  const a = event.order.find(c => c.id === (role === "A" ? "focal" : "opponent"));
  const b = event.order.find(c => c !== a);
  if (!a || !b) throw new Error("Invalid W7 slots");
  let left = rng.nextIntInclusive(1, 6) + 3;
  let right = rng.nextIntInclusive(1, 6) + 3;
  if (a.roll !== left || b.roll !== right) throw new Error("Invalid W7 initiative rolls");
  let ties = 0;
  while (left === right)
  {
    left = rng.nextIntInclusive(1, 6) + 3;
    right = rng.nextIntInclusive(1, 6) + 3;
    if (a.tieBreaks?.[ties] !== left || b.tieBreaks?.[ties] !== right) throw new Error("Invalid W7 tie");
    ties++;
  }
  if (ties !== (a.tieBreaks?.length ?? 0) || ties !== (b.tieBreaks?.length ?? 0) ||
    event.order[0] !== (left > right ? a : b)) throw new Error("Invalid W7 initiative order");
  return (flat: number, raw: number, critical: boolean) => {
    const x = rng.nextIntInclusive(1, 12);
    const y = rng.nextIntInclusive(1, 12);
    const extra = rng.nextIntInclusive(1, 8);
    const crits = Number(x >= 11) + Number(y >= 11);
    if (raw !== x + y + 6 + 3 * crits + extra + flat || critical !== (crits > 0))
      throw new Error("W7 draws diverged");
  };
}

export function observe(log: CombatLog, { variant, armor, stance, cooldown, role }: Assignment)
{
  const checkRoll = expectedRolls(log, role);
  const resistance = stance === "defensive" ? 4 : 0;
  let round = 0, uses = 0, resisted = 0, spent = 0, hp: number = study.hp;
  let used = false, prior = 0, struck = false;
  const raw: number[] = [];
  for (const event of log.events)
  {
    if (event.kind === "reaction" || event.kind === "stanceChange") throw new Error("Unexpected W7 interruption");
    if (event.kind === "roundStart")
    {
      if (used || prior || event.round !== ++round) throw new Error("Invalid W7 round");
      struck = false;
    }
    if (event.kind === "maneuver")
    {
      if (event.actorId !== "opponent" || event.maneuverId !== variant ||
        event.castTime !== "Standardowa" || event.cooldown !== cooldown || struck || used) throw new Error("Unexpected W7 action");
      used = true;
      uses++;
    }
    if (event.kind === "damage")
    {
      // Only a fully absorbed six may be ignored by the weapon-only HP observer.
      if (variant !== "split" || !used || prior || event.sourceId !== "opponent" ||
        event.targetId !== "focal" || event.amount !== 0 || event.remainingHp !== hp ||
        event.damageType !== "zwyczajne") throw new Error("Unexpected W7 separate source");
      prior = verifyLayers(event.defense, 6, resistance, armor, 0);
      spent += prior;
      resisted += resistance;
    }
    if (event.kind !== "attack") continue;
    if (event.castTime !== "Standardowa") throw new Error("Unexpected W7 attack cost");
    if (event.actorId === "focal")
    {
      checkRoll(stance === "defensive" ? 4 : 7, event.raw, event.critical);
      const reduction = verifyLayers(event.defense, event.raw, 0, 5, 0);
      if (event.dealt !== event.raw - reduction) throw new Error("Invalid W7 opponent loss");
      raw.push(event.raw);
      continue;
    }
    if (struck || used !== ((round - 1) % cooldown === 0) || !!prior !== (used && variant === "split"))
      throw new Error("Unexpected W7 cadence");
    checkRoll(used && !prior ? 7 : 1, event.raw, event.critical);
    const reduction = verifyLayers(event.defense, event.raw, resistance, armor, prior);
    if (event.dealt !== event.raw - resistance - reduction) throw new Error("Invalid W7 loss");
    spent += reduction;
    resisted += resistance;
    hp = event.remainingHp;
    raw.push(event.raw + (prior ? 6 : 0));
    struck = true;
    used = false;
    prior = 0;
  }
  const result = verdict({ ...log, events: log.events.filter(e => e.kind !== "damage") });
  if (round !== result.rounds || used || prior) throw new Error("Unfinished W7 action");
  return { ...result, uses, resisted, spent, raw };
}

export function verifyPair(a: ReturnType<typeof observe>, b: ReturnType<typeof observe>)
{
  if (a.first !== b.first || a.raw.slice(0, b.raw.length).some((value, i) => value !== b.raw[i]))
    throw new Error("W7 raw totals or initiative differ before the first elimination");
}
