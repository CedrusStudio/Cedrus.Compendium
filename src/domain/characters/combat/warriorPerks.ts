import type { Perk } from "@/domain/characters/Perk";
import type { Offense, WeaponOffense } from "./Offense";

export type WarriorPerks = { greaterFencing: number; weaponFocus: number };

/**
 * Only authored rank families participate. A requirement, inverse catalog
 * link, descriptive text or a duplicate lower rank grants no extra bonus.
 * Stored statistic values on the sheet remain authoritative.
 */
export function readWarriorPerks(perks: readonly Perk[] = []): WarriorPerks
{
  let greaterFencing = 0;
  let weaponFocus = 0;
  for (const { name, grade } of perks)
  {
    if (!Number.isInteger(grade) || grade < 1) continue;
    if (name === "Większy Fechtunek" && grade <= 12) greaterFencing = Math.max(greaterFencing, grade);
    if (name === "Skupienie na Broni" && grade <= 3) weaponFocus = Math.max(weaponFocus, grade);
  }
  return { greaterFencing, weaponFocus };
}

/** Reject stale or ambiguous profile identities instead of applying to multiple weapon sets. */
export function canFocusOffense(offenses: readonly Offense[], id: string | undefined): boolean
{
  return !!id && offenses.filter(offense => offense.id === id).length === 1;
}

/** Only an explicitly added focus changes damage. The amount for a manual
 * profile is its nominal share of the entered per-die bonus. */
export type FocusContribution = { dice: number; grade: number; added: boolean };

/**
 * Apply to a fresh physical attack profile, before rolling. Weapon bonus is
 * per die, so immunity, stagger and changes to dice count work without a
 * second calculation. Ordinary damage components keep their flat bonuses.
 */
export function withWeaponFocus(offense: Offense, grade: number): Offense
{
  if (!Number.isInteger(grade) || grade < 1 || grade > 3) return offense;
  const focus = (weapon: WeaponOffense): WeaponOffense => ({ ...weapon, bonus: weapon.bonus + grade });
  return {
    ...offense,
    leadingWeapon: focus(offense.leadingWeapon),
    secondaryWeapon: offense.secondaryWeapon && focus(offense.secondaryWeapon),
  };
}
