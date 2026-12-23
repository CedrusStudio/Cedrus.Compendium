import type { Offense, WeaponOffense, WeaponSlot } from "@/domain/characters/combat/Offense";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { selectDefaultOffense, type CombatantSnapshot } from "./CombatantSnapshot";
import { isUnarmedAttack } from "./unarmed";
import { extraWeapon, withProfileDie } from "./warriorTactics";

export type MeleeContestKind = "heavyBlow" | "shatter" | "barrage" | "furiousCharge";
export type WarriorMeleeKind = MeleeContestKind | "professionalStrike" | "splitStrike";

export type WarriorMeleeModifier =
  | { kind: "barrage" | "furiousCharge" }
  | { kind: "professionalStrike" | "splitStrike"; grade: number };

export function isWarriorMelee(marker: ManeuverDefinition["warrior"]): marker is WarriorMeleeKind
{
  return marker === "heavyBlow" || marker === "shatter" || marker === "barrage" || marker === "furiousCharge" ||
    marker === "professionalStrike" || marker === "splitStrike";
}

export function warriorMeleeProfile(snapshot: CombatantSnapshot, marker: WarriorMeleeKind): Offense | undefined
{
  if (snapshot.attackKind !== "melee" || (marker === "professionalStrike" && !isUnarmedAttack(snapshot))) return;
  return selectDefaultOffense(snapshot);
}

function raiseGrade(pool: WeaponOffense, grade: number): WeaponOffense
{
  return pool.amount > 0 && pool.grade > 0 ? { ...pool, grade: pool.grade + grade } : pool;
}

/** Adjust the pending weapon pools before immunity chooses which dice to remove. */
export function prepareWarriorMeleeOffense(
  offense: Offense, modifier?: WarriorMeleeModifier,
): { offense: Offense; discardLowestWeapon?: WeaponSlot }
{
  if (!modifier) return { offense };
  if ("grade" in modifier)
  {
    return {
      offense: {
        ...offense,
        leadingWeapon: raiseGrade(offense.leadingWeapon, modifier.grade),
        ...(offense.secondaryWeapon && { secondaryWeapon: raiseGrade(offense.secondaryWeapon, modifier.grade) }),
      },
    };
  }
  const slot = extraWeapon(offense);
  if (!slot) return { offense };
  return {
    offense: withProfileDie(offense, slot),
    ...(modifier.kind === "furiousCharge" && { discardLowestWeapon: slot }),
  };
}
