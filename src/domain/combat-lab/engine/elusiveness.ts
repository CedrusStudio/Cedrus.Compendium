import { statEffectToProfile } from "../effects/statBuff";
import { effectiveSkills } from "./buffs";
import { activeBuffProfiles, type CombatantRuntime } from "./CombatState";

const ELUSIVENESS_OWN_TURNS = 3;

export function elusivenessValue(actor: CombatantRuntime): number
{
  const { value, bonus } = effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor)).characteristics.dexterity;
  return value + bonus;
}

/** Capture the modifier on declaration and increase dodge without resetting the round's spending. */
export function declareElusiveness(actor: CombatantRuntime)
{
  const dodge = elusivenessValue(actor);
  const ownTurns = ELUSIVENESS_OWN_TURNS;
  const profile = statEffectToProfile({ type: "stat", mode: "self", dodge, duration: ownTurns });
  actor.activeBuffs.push({ profile, remaining: ownTurns, elusiveness: true });
  return { dodge, ownTurns };
}

export function advanceElusiveness(actor: CombatantRuntime): true | undefined
{
  if (!actor.activeBuffs.some(buff => buff.elusiveness)) return;
  let expired: true | undefined;
  actor.activeBuffs = actor.activeBuffs.filter(buff => {
    if (!buff.elusiveness || --buff.remaining > 0) return true;
    expired = true;
    return false;
  });
  return expired;
}
