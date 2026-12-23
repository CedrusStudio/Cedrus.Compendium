import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, type CombatantRuntime } from "../CombatState";
import { prepareRangedHitTest, rangedHitChance, type ShotManeuver } from "../resolveRangedAttack";
import { expectedPiercingBonus } from "../warriorShots";
import { activeShotReflex, SUDDEN_COVER_SHOT_REFLEX } from "../warriorRuntime";

/** Cover can prevent a hit or reduce damage that depends on the shot's margin. */
export function canCoverChangeShot(
  defender: CombatantRuntime, attacker: CombatantRuntime, distanceST: number, shotManeuver?: ShotManeuver, shotGrade?: number,
): boolean
{
  if (activeShotReflex(defender) || !selectDefaultOffense(attacker.snapshot)) return false;

  const test = prepareRangedHitTest(attacker.snapshot, defender.snapshot, {
    distanceST, shotManeuver, shotGrade,
    shotReflex: SUDDEN_COVER_SHOT_REFLEX,
    attackerBuffs: activeBuffProfiles(attacker, "rangedPhysical"),
    defenderBuffs: activeBuffProfiles(defender),
  });
  return rangedHitChance(test, test.stWithoutCover) > rangedHitChance(test)
    || expectedPiercingBonus(test, test.stWithoutCover) > expectedPiercingBonus(test);
}
