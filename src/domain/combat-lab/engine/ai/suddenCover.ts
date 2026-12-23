import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, type CombatantRuntime } from "../CombatState";
import { prepareRangedHitTest } from "../resolveRangedAttack";
import { activeShotReflex, SUDDEN_COVER_SHOT_REFLEX } from "../warriorRuntime";

/** A shot changes from a hit to a miss only for results in (old ST, new ST]. */
export function canCoverChangeShot(defender: CombatantRuntime, attacker: CombatantRuntime, distanceST: number): boolean
{
  if (activeShotReflex(defender) || !selectDefaultOffense(attacker.snapshot)) return false;

  const { precisionGrade, precisionBonus, st, stWithoutCover } = prepareRangedHitTest(attacker.snapshot, defender.snapshot, {
    distanceST,
    shotReflex: SUDDEN_COVER_SHOT_REFLEX,
    attackerBuffs: activeBuffProfiles(attacker, "rangedPhysical"),
    defenderBuffs: activeBuffProfiles(defender),
  });
  const firstPreventableFace = Math.max(1, Math.floor(stWithoutCover - precisionBonus) + 1);
  const lastPreventableFace = Math.min(Math.max(1, precisionGrade * 2), Math.floor(st - precisionBonus));
  return firstPreventableFace <= lastPreventableFace;
}
