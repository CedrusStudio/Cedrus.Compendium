import type { Offense } from "@/domain/characters/combat/Offense";
import type { Perk } from "@/domain/characters/Perk";
import type { Statistic } from "@/domain/characters/statistics/Statistic";
import type { CombatantSnapshot } from "./CombatantSnapshot";
import { selectDefaultOffense } from "./CombatantSnapshot";

/** Keep an unarmed declaration local to the selected melee profile. */
export function isUnarmedAttack(snapshot: CombatantSnapshot): boolean
{
  return snapshot.attackKind === "melee" && !!snapshot.unarmedOffenseId
    && selectDefaultOffense(snapshot)?.id === snapshot.unarmedOffenseId;
}

/** Only the counts from the selected sheet profile are omitted. An explicit effect may add dice later. */
export function unarmedBaseDice(offense: Offense): number
{
  return offense.damageBonus.amount + (offense.additionalDamageBonus?.amount ?? 0);
}

export function withoutBaseDamageDice(offense: Offense): Offense
{
  return {
    ...offense,
    damageBonus: { ...offense.damageBonus, amount: 0 },
    ...(offense.additionalDamageBonus && {
      additionalDamageBonus: { ...offense.additionalDamageBonus, amount: 0 },
    }),
  };
}

export function defensiveMartialRank(perks: readonly Pick<Perk, "name" | "grade" | "description">[]): number
{
  let rank = 0;
  for (const { name, grade, description } of perks)
  {
    if (name === "Defensywna walka wręcz" && Number.isInteger(grade) && grade >= 1 && grade <= 4 &&
      description === `Dodaje ${grade} redukcji z parowania walcząc wręcz przeciwko przeciwnikowi używającemu walki wręcz.`)
      rank = Math.max(rank, grade);
  }
  return rank;
}

export function martialValue(stat: Statistic): number
{
  return stat.value + stat.bonus;
}

/** The stored total normally includes both the skill and the conditional perk. */
export function parryAdjustment(snapshot: CombatantSnapshot, stat: Statistic, incomingUnarmed: boolean): number
{
  if (!isUnarmedAttack(snapshot)) return 0;
  const rank = snapshot.defensiveMartialRank ?? 0;
  const requested = incomingUnarmed ? rank : 0;
  const included = snapshot.defensiveMartialMissing ? 0 : rank;
  return (snapshot.addMartialParry ? martialValue(stat) : 0) + requested - included;
}
