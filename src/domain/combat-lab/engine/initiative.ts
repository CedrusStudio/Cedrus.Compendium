import type { CombatantRuntime } from "./CombatState";
import type { CombatLogBuilder } from "./CombatLog";
import type { Rng } from "@/domain/combat-lab/rng/Rng";
import { getStatisticTotalTestValue } from "@/domain/characters/statistics/Statistic";

function roll(combatant: CombatantRuntime, rng: Rng): number
{
  const stat = combatant.snapshot.initiative;
  const modifier = getStatisticTotalTestValue(stat);
  if (!Number.isSafeInteger(stat.grade) || stat.grade < 1 || !Number.isFinite(modifier))
  {
    throw new RangeError("Invalid initiative statistic.");
  }
  return rng.nextIntInclusive(1, stat.grade * 2) + modifier - (combatant.legacyWingSpreadPenalty ?? 0);
}

/** The first result is the established initiative. Rerolls order only the tied group. */
export function orderDuel(a: CombatantRuntime, b: CombatantRuntime, rng: Rng, log: CombatLogBuilder, legacyInitiative = false): CombatantRuntime[]
{
  a.initiativeRoll = roll(a, rng);
  b.initiativeRoll = roll(b, rng);
  return orderByInitiative(a, b, rng, log, legacyInitiative);
}

export function standUp(actor: CombatantRuntime, rng: Rng, log: CombatLogBuilder): void
{
  actor.prone = false;
  actor.initiativeRoll = roll(actor, rng);
  log.push({ kind: "standUp", actorId: actor.snapshot.id, initiative: actor.initiativeRoll });
}

/** Re-evaluate the order using the current established results. */
export function orderByInitiative(a: CombatantRuntime, b: CombatantRuntime, rng: Rng, log: CombatLogBuilder, legacyInitiative = false): CombatantRuntime[]
{
  let left = a.initiativeRoll;
  let right = b.initiativeRoll;
  const rollsA: number[] = [];
  const rollsB: number[] = [];
  while (left === right)
  {
    // Fail explicitly for a corrupt or non-progressing random stream.
    if (rollsA.length === 128) throw new RangeError("Initiative tie did not resolve.");
    left = legacyInitiative ? roll(a, rng) : rng.nextIntInclusive(1, 6);
    right = legacyInitiative ? roll(b, rng) : rng.nextIntInclusive(1, 6);
    rollsA.push(left);
    rollsB.push(right);
  }
  const order = left > right ? [a, b] : [b, a];
  log.push({
    kind: "initiative",
    ...(!legacyInitiative && rollsA.length > 0 && { tieBreakDie: 6 as const }),
    order: order.map(c => ({
      id: c.snapshot.id,
      roll: c.initiativeRoll,
      ...(rollsA.length ? { tieBreaks: c === a ? rollsA : rollsB } : {}),
    })),
  });
  return order;
}
