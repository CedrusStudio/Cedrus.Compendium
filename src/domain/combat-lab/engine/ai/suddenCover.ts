import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, isStaggered, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { prepareRangedHitTest, rangedHitChance, type ShotManeuver } from "../resolveRangedAttack";
import { expectedAdvancedShotDamage, expectedPiercingBonus } from "../warriorShots";
import { activeShotReflex, SUDDEN_COVER_SHOT_REFLEX } from "../warriorRuntime";
import { applyStaggerToOffense, stripCritical } from "@/domain/characters/combat/Offense";
import { sensibleWeaponPlacement } from "../advancedShots";
import { defenseForHit, effectiveOffense } from "../buffs";
import { prepareDamageDice } from "../rollOffense";

/** Cover can prevent a hit or reduce damage that depends on the shot's margin. */
export function canCoverChangeShot(
  defender: CombatantRuntime, attacker: CombatantRuntime, distanceST: number, shotManeuver?: ShotManeuver, shotGrade?: number,
): boolean
{
  const offense = selectDefaultOffense(attacker.snapshot);
  if (activeShotReflex(defender) || !offense) return false;

  const attackerBuffs = activeBuffProfiles(attacker, "rangedPhysical");
  const defenderBuffs = activeBuffProfiles(defender);
  const test = prepareRangedHitTest(attacker.snapshot, defender.snapshot, {
    distanceST, shotManeuver, shotGrade,
    shotReflex: SUDDEN_COVER_SHOT_REFLEX,
    attackerBuffs, defenderBuffs,
  });
  if (rangedHitChance(test, test.stWithoutCover) > rangedHitChance(test)) return true;
  if (test.st === test.stWithoutCover) return false;
  if (test.shotManeuver === "masterShot")
    return expectedAdvancedShotDamage(test, 0, test.stWithoutCover) > expectedAdvancedShotDamage(test, 0, test.st);
  if (test.shotManeuver === "sensibleShot")
  {
    const guard = defenseForHit(defender.snapshot, defenderBuffs, isStaggered(defender));
    const current = effectiveOffense(offense, attackerBuffs);
    const adjusted = isStaggered(attacker) ? applyStaggerToOffense(current) : suppressCriticals(attacker) ? stripCritical(current) : current;
    const { offense: surviving } = prepareDamageDice(adjusted, guard?.immunity ?? 0, attacker.rollMods, false, attacker.legacyW16);
    const choice = sensibleWeaponPlacement(surviving, attacker.snapshot.advancedShots?.sensibleShotWeapon);
    return !!choice && choice.gain > 0 &&
      expectedAdvancedShotDamage(test, 0, test.stWithoutCover, choice.gain, false) >
      expectedAdvancedShotDamage(test, 0, test.st, choice.gain, false);
  }
  return expectedPiercingBonus(test, test.stWithoutCover) > expectedPiercingBonus(test);
}
