import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, type CombatantRuntime } from "../CombatState";
import { prepareRangedHitTest, rangedHitChance, type ShotManeuver } from "../resolveRangedAttack";
import { activeShotReflex, SUDDEN_COVER_SHOT_REFLEX } from "../warriorRuntime";

/** A shot changes from a hit to a miss only for results in (old ST, new ST]. */
export function canCoverChangeShot(defender: CombatantRuntime, attacker: CombatantRuntime, distanceST: number, shotManeuver?: ShotManeuver): boolean
{
  if (activeShotReflex(defender) || !selectDefaultOffense(attacker.snapshot)) return false;

  const test = prepareRangedHitTest(attacker.snapshot, defender.snapshot, {
    distanceST, shotManeuver,
    shotReflex: SUDDEN_COVER_SHOT_REFLEX,
    attackerBuffs: activeBuffProfiles(attacker, "rangedPhysical"),
    defenderBuffs: activeBuffProfiles(defender),
  });
  return rangedHitChance(test, test.stWithoutCover) > rangedHitChance(test);
}
