import { getStatisticTotalTestValue } from "@/domain/characters/statistics/Statistic";
import { activeBuffProfiles, type CombatantRuntime } from "./CombatState";
import { effectiveSkills } from "./buffs";

export function opposedSkills(actor: CombatantRuntime, opponent: CombatantRuntime)
{
  const skills = effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor));
  if (!actor.prone || opponent.prone) return skills;

  const strength = skills.characteristics.strength;
  const testValue = Math.floor(getStatisticTotalTestValue(strength) / 2);
  return {
    ...skills,
    characteristics: { ...skills.characteristics, strength: { ...strength, value: testValue, bonus: 0, testBonus: 0 } },
  };
}
