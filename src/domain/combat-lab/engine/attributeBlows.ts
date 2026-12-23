import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { statEffectToProfile } from "../effects/statBuff";
import { activeBuffProfiles, type CombatantRuntime } from "./CombatState";
import { effectiveSkills } from "./buffs";

type Marker = ManeuverDefinition["warrior"];
type AttributeBlow = "pressureBlow" | "rawStrength" | "hawkStrike";
export type AttributeAddition = { kind: AttributeBlow; damage: number; reduction: number };

export function isAttributeBlow(marker: Marker): marker is AttributeBlow
{
  return marker === "pressureBlow" || marker === "rawStrength" || marker === "hawkStrike";
}

/** One read at declaration. An interrupt removes only the pending damage. */
export function attributeAddition(actor: CombatantRuntime, kind: AttributeBlow): AttributeAddition
{
  if (kind === "hawkStrike")
    return { kind, damage: actor.snapshot.skills.attributes.fencing.value, reduction: 0 };
  const skills = effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor, "melee"));
  if (kind === "pressureBlow")
  {
    const { value, bonus } = skills.attributes.fortitude;
    const damage = value + bonus;
    return { kind, damage, reduction: -Math.ceil(Math.max(0, damage) / 2) };
  }
  const { value, bonus } = skills.characteristics.strength;
  const amount = Math.floor((value + bonus) / 3);
  return { kind, damage: amount, reduction: amount };
}

export function powerParryValue(actor: CombatantRuntime): number
{
  const { value, bonus } = effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor)).characteristics.strength;
  return Math.max(0, value + bonus);
}

export function changeRoundDefense(actor: CombatantRuntime, reductionBonus: number, immunity = 0)
{
  const profile = statEffectToProfile({ type: "stat", mode: "self", reductionBonus, immunity, duration: 1, roundEnd: true });
  actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true });
}

export function declareAttributeBlow(actor: CombatantRuntime, marker: Marker)
{
  if (!isAttributeBlow(marker)) return;
  const addition = attributeAddition(actor, marker);
  if (addition.reduction) changeRoundDefense(actor, addition.reduction);
  return addition;
}
