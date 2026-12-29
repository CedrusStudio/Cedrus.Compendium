import { expectedWeaponDie, type Offense, type WeaponSlot } from "@/domain/characters/combat/Offense";

export function countOffenseDice(offense: Offense)
{
  return [offense.leadingWeapon, offense.secondaryWeapon, offense.damageBonus, offense.additionalDamageBonus]
    .reduce((sum, pool) => sum + (pool && pool.grade > 0 ? pool.amount : 0), 0);
}

export type DuelDefenseModifiers = {
  deflected?: boolean;
  antiZeal?: boolean;
};

export type DuelDefenseReceipt = {
  deflectedWeapon?: WeaponSlot;
  antiZeal?: { dice: number; used: number };
};

/** After stagger, before immunity. Unlike stagger the remaining weapon can still score criticals. */
export function deflectWeapon(offense: Offense, preferred?: WeaponSlot)
{
  const slots: WeaponSlot[] = ["leadingWeapon", "secondaryWeapon"];
  const available = slots.filter(key => (offense[key]?.amount ?? 0) > 0);
  const slot = preferred && available.includes(preferred) ? preferred
    : available.sort((a, b) => expectedWeaponDie(offense[a]!) - expectedWeaponDie(offense[b]!))[0];
  if (!slot) return { offense };
  const weapon = offense[slot]!;
  return { offense: { ...offense, [slot]: { ...weapon, amount: weapon.amount - 1 } }, deflectedWeapon: slot };
}

/** Attribute the shared temporary layer once, including when resistance absorbs the whole hit. */
export function duelDefenseReceipt(
  weapon: WeaponSlot | undefined, antiZeal: boolean | undefined, dice: number, temporary = 0, steel = 0,
): DuelDefenseReceipt
{
  return {
    ...(weapon && { deflectedWeapon: weapon }),
    ...(antiZeal && { antiZeal: { dice, used: Math.max(0, temporary - steel) } }),
  };
}
