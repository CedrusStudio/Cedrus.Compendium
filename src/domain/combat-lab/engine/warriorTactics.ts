import { expectedDie, expectedWeaponDie, type Offense, type WeaponSlot } from "@/domain/characters/combat/Offense";
import { remainingDefense } from "@/domain/characters/combat/DefenseResolution";
import { selectDefaultOffense } from "./CombatantSnapshot";
import { activeBuffProfiles, isStaggered, type CombatantRuntime } from "./CombatState";
import { defenseForHit, effectiveOffense } from "./buffs";
import { applyImmunity } from "./rollOffense";
import { isUnarmedAttack } from "./unarmed";
import { expectedOffenseDamage } from "./ai/expectedDamage";

export const STEEL_PROTECTION_COST = 10;
export const tailBlock = (grade: number) => grade + 1;

export function canTradeArmor(actor: CombatantRuntime): boolean
{
  if (actor.snapshot.usesHeavyArmor !== true) return false;
  const defense = defenseForHit(actor.snapshot, activeBuffProfiles(actor), isStaggered(actor));
  return !!defense && remainingDefense(defense, actor.defenseSpent).protection >= STEEL_PROTECTION_COST;
}

/** Honor the selected weapon. Otherwise choose the largest expected die, preferring the lead weapon on ties. */
export function chooseWeapon(offense: Offense, preferred?: WeaponSlot): WeaponSlot | undefined
{
  let choice: WeaponSlot | undefined;
  let best = -Infinity;
  for (const slot of ["leadingWeapon", "secondaryWeapon"] as const)
  {
    const pool = offense[slot];
    if (!pool || pool.amount <= 0 || pool.grade <= 0) continue;
    if (slot === preferred) return slot;
    const value = expectedWeaponDie(pool);
    if (value > best)
    {
      best = value;
      choice = slot;
    }
  }
  return choice;
}

/** Extend the original pool before immunity. This preserves phantom, critical, focus and follow-up semantics. */
export function withProfileDie(offense: Offense, slot: AdvantagePool): Offense
{
  const pool = offense[slot];
  if (!pool || pool.amount <= 0 || pool.grade <= 0) return offense;
  return { ...offense, [slot]: { ...pool, amount: pool.amount + 1 } };
}

export function knightWeapon(actor: CombatantRuntime): WeaponSlot | undefined
{
  const base = selectDefaultOffense(actor.snapshot);
  if (!base || actor.snapshot.attackKind !== "melee" || isUnarmedAttack(actor.snapshot)) return;
  return chooseWeapon(effectiveOffense(base, activeBuffProfiles(actor, "melee")), actor.snapshot.knightWeapon);
}

/** Ordinary extra weapon dice go to the smaller active pool. Knightly Move is an explicit exception. */
export function extraWeapon(offense: Offense): WeaponSlot | undefined
{
  const { leadingWeapon: a, secondaryWeapon: b } = offense;
  if (a.amount > 0 && a.grade > 0 && b && b.amount > 0 && b.grade > 0 && a.amount !== b.amount)
    return a.amount < b.amount ? "leadingWeapon" : "secondaryWeapon";
  return chooseWeapon(offense);
}

export type AdvantagePool = WeaponSlot | "damageBonus" | "additionalDamageBonus";

export function armedAdvantage(offense: Offense, preferred?: "weapon" | "damage"): AdvantagePool | undefined
{
  const slot = extraWeapon(offense);
  let damage: "damageBonus" | "additionalDamageBonus" | undefined;
  let best = -Infinity;
  for (const key of ["damageBonus", "additionalDamageBonus"] as const)
  {
    const pool = offense[key];
    if (!pool || pool.amount <= 0 || pool.grade <= 0) continue;
    const value = expectedDie(pool.grade);
    if (value > best)
    {
      best = value;
      damage = key;
    }
  }
  if (!slot) return damage;
  if (!damage || preferred === "weapon") return slot;
  return preferred === "damage" || best > expectedWeaponDie(offense[slot]!) ? damage : slot;
}

/** Compare expected dice damage for this profile, before resistance and critical reduction. */
export function expectedTacticGain(actor: CombatantRuntime, opponent: CombatantRuntime, tactic: "steelClad" | "knightlyMove" | "awareness"): number
{
  const armor = tactic !== "knightlyMove";
  const attacker = armor ? opponent : actor;
  const defender = armor ? actor : opponent;
  const base = selectDefaultOffense(attacker.snapshot);
  if (!base) return 0;
  const offense = effectiveOffense(base, activeBuffProfiles(attacker, attacker.snapshot.attackKind));
  const guard = defenseForHit(defender.snapshot, activeBuffProfiles(defender), isStaggered(defender));
  const immunity = guard?.immunity ?? 0;
  const previous = expectedOffenseDamage(applyImmunity(offense, immunity));
  if (armor)
    return Math.max(0, previous - expectedOffenseDamage(applyImmunity(offense, immunity + 1)) - (tactic === "steelClad" ? STEEL_PROTECTION_COST : 0));
  const slot = chooseWeapon(offense, actor.snapshot.knightWeapon);
  return slot ? expectedOffenseDamage(applyImmunity(withProfileDie(offense, slot), immunity)) - previous : 0;
}
