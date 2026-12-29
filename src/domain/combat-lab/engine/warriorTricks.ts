import { damageDieGradeForMargin, roll } from "@/domain/characters/combat/Offense";
import { statEffectToProfile } from "../effects/statBuff";
import type { DamageTick } from "../effects/Effect";
import type { RandomSource } from "../rng/Rng";
import type { CombatLogBuilder } from "./CombatLog";
import type { CombatantRuntime } from "./CombatState";

const BLEED: DamageTick = { damage: { amount: 0, grade: 0, bonus: 1 }, damageType: "śmiertelne" };
export type FalseFeintRoll = { grade: number; faces: [number]; reduction: number };

export function cunningTurnBonus(rank: number): number
{
  return rank + 2;
}

export function queueCunningTurn(actor: CombatantRuntime, rank: number, log: CombatLogBuilder): void
{
  const amount = cunningTurnBonus(rank);
  actor.pendingCunningTurn = amount;
  log.push({ kind: "artificeBonus", change: "queued", actorId: actor.snapshot.id, amount });
}

export function beginCunningTurn(actor: CombatantRuntime, log: CombatLogBuilder): void
{
  const amount = actor.pendingCunningTurn;
  if (!amount) return;
  delete actor.pendingCunningTurn;
  const profile = statEffectToProfile({ type: "stat", mode: "self", artifice: amount, duration: 1 });
  actor.activeBuffs.push({ profile: { ...profile, id: "cunningTurn" }, remaining: 1, cunningTurn: amount });
  log.push({ kind: "artificeBonus", change: "active", actorId: actor.snapshot.id, amount });
}

export function finishCunningTurn(actor: CombatantRuntime, log: CombatLogBuilder): void
{
  const index = actor.activeBuffs.findIndex(buff => buff.cunningTurn !== undefined);
  const amount = actor.activeBuffs[index]?.cunningTurn;
  if (amount === undefined) return;
  actor.activeBuffs.splice(index, 1);
  log.push({ kind: "artificeBonus", change: "expired", actorId: actor.snapshot.id, amount });
}

export function bleedingStrikeDuration(rank: number, hpLoss: number): number
{
  if (hpLoss <= 0) return 0;
  const extraTurns = (rank - 1) * 2;
  return Math.min(6 + extraTurns, Math.floor(hpLoss) + extraTurns);
}

export function applyBleedingStrike(
  actor: CombatantRuntime, target: CombatantRuntime, rank: number, hpLoss: number, log: CombatLogBuilder,
): void
{
  const turns = bleedingStrikeDuration(rank, hpLoss);
  if (!turns) return;
  const current = target.statuses.find(status => status.bleedingStrike);
  const previous = current?.remaining ?? 0;
  const duration = Math.max(turns, previous);
  const sourceId = actor.snapshot.id;
  if (current) current.remaining = duration;
  else target.statuses.push({
    status: "bleeding", bleedingStrike: true, remaining: duration, stacks: 1, tick: BLEED, sourceId,
  });
  log.push({ kind: "statusApplied", sourceId, targetId: target.snapshot.id, status: "bleeding", duration,
    stacks: 1, bleedingStrike: { rank, hpLoss, addedTurns: duration - previous } });
}

export function rollFalseFeint(margin: number, random: RandomSource): FalseFeintRoll | undefined
{
  const grade = damageDieGradeForMargin(margin);
  if (!grade) return;
  const reduction = roll(grade, random);
  return { grade, faces: [reduction], reduction };
}

export function grantFalseFeint(actor: CombatantRuntime, reduction: number): void
{
  if (reduction) actor.defenseSpent.temporaryUnique = (actor.defenseSpent.temporaryUnique ?? 0) + reduction;
}

export function expireFalseFeint(actor: CombatantRuntime, log: CombatLogBuilder): void
{
  const remaining = actor.defenseSpent.temporaryUnique;
  if (remaining === undefined) return;
  delete actor.defenseSpent.temporaryUnique;
  if (remaining > 0) log.push({ kind: "falseFeintExpired", actorId: actor.snapshot.id, remaining });
}
