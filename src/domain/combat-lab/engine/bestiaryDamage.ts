import { bypassesDefense } from "@/domain/characters/combat/DefenseResolution";
import type { Offense } from "@/domain/characters/combat/Offense";
import type { DamageType } from "../effects/Effect";
import type { CombatantRuntime } from "./CombatState";
import { dealDamage } from "./damage";

export type DevilDamagePool = "damageBonus" | "additionalDamageBonus";
export type DevilDamageDie = { pool: DevilDamagePool; grade: number; isPhantom: boolean };
export type DevilDamageReceipt = DevilDamageDie & { roll?: number };
export type RendReceipt = { before: number; bonus: number };
export type AntiCleaveReceipt = { maneuverId: string; before: number; reduction: number };
export type ImpaleReceipt = { originalHpLoss: number; extraHpLoss: number };

export function selectDevilDamageDie(offense: Offense, preferred?: DevilDamagePool): DevilDamageDie | undefined
{
  const pools: DevilDamagePool[] = preferred ? [preferred] : ["damageBonus", "additionalDamageBonus"];
  for (const pool of pools)
  {
    const spec = offense[pool];
    if (spec && spec.amount > 0 && spec.grade > 0)
      return { pool, grade: spec.grade, isPhantom: spec.isPhantom };
  }
}

export function withDevilDamageDie(offense: Offense, die: DevilDamageDie): Offense
{
  const pool = offense[die.pool];
  return pool ? { ...offense, [die.pool]: { ...pool, amount: pool.amount + 1 } } : offense;
}

export function rendBonus(raw: number): number
{
  return Math.floor(Math.max(0, raw) / 5);
}

export function canAntiCleave(category: DamageType | "shot"): boolean
{
  return category === "shot" || !bypassesDefense(category);
}

export function antiCleaveReduction(raw: number): number
{
  const damage = Math.max(0, raw);
  return Math.min(damage, Math.ceil(damage / 10));
}

export function resolveAntiCleave(
  before: number, category: DamageType, maneuverId?: string,
): AntiCleaveReceipt | undefined
{
  if (maneuverId && canAntiCleave(category))
    return { maneuverId, before, reduction: antiCleaveReduction(before) };
}

export function impaleDamage(hpLoss: number): number
{
  return Math.floor(Math.max(0, hpLoss) / 2);
}

/** Apply one resolved weapon hit; Impale only uses the health lost to that hit. */
export function dealWeaponHit(
  target: CombatantRuntime, damage: number, sourceId: string, impales: boolean,
): { remainingHp: number; impale?: ImpaleReceipt }
{
  const before = target.currentHp;
  const remainingHp = dealDamage(target, damage, false, sourceId);
  if (!impales) return { remainingHp };
  const originalHpLoss = before - remainingHp;
  const extraHpLoss = impaleDamage(originalHpLoss);
  return {
    remainingHp: extraHpLoss ? dealDamage(target, extraHpLoss, true, sourceId) : remainingHp,
    impale: { originalHpLoss, extraHpLoss },
  };
}
