import type { Character } from "../Character";
import type { Mode } from "./Mode";
import type { CombatAction } from "./CombatActions";
import { includesAttack, matchesTagBan, projectWarriorMode, type ModeSlot } from "../../combat-lab/effects/warriorModes";

export function savedCombatModes(character: Character): { stanceId?: string; stateId?: string }
{
  return {
    stanceId: character.stanceModifierProfiles.find(profile =>
      character.activeStanceModifierProfileIds.includes(profile.id)
      && character.stances.some(stance => stance.id === profile.linkedEntityId))?.linkedEntityId,
    stateId: character.stateModifierProfiles.find(profile =>
      character.activeStateModifierProfileIds.includes(profile.id)
      && character.states.some(state => state.id === profile.linkedEntityId))?.linkedEntityId,
  };
}

/** Read only unconditional bans. Bonuses on a live sheet still require the player's linked profiles. */
function passiveRules(slot: ModeSlot, mode?: Mode)
{
  if (!mode || mode.simulatable === false) return [];
  return projectWarriorMode(slot, mode) ?? mode.effects ?? [];
}

export function excludedStanceIds(character: Character, stateId?: string): string[]
{
  const effects = passiveRules("state", character.states.find(mode => mode.id === stateId));
  return character.stances.filter(stance => effects.some(effect => effect.type === "forbidTag" &&
    effect.duration === 0 && matchesTagBan(stance.tags, effect, "stances"))).map(stance => stance.id);
}

export function stanceActionFilter(character: Character, stanceId?: string)
{
  const effects = passiveRules("stance", character.stances.find(mode => mode.id === stanceId));
  if (!effects.some(effect => effect.type === "forbidAction" && effect.duration === 0 && effect.action === "attack"))
    return;

  return (action: CombatAction): boolean => {
    if (!("id" in action)) return false;
    const offensive = (tags: string[] | undefined) => tags?.some(tag => tag.trim().toLowerCase() === "ofensywa");
    if (action.kind === "spell")
    {
      // The interactive sheet can also list defensive spells. Lab spells all represent damage.
      const spell = character.powers.flatMap(power => power.spells).find(item => item.id === action.id);
      return !offensive(spell?.tags);
    }
    const maneuver = character.maneuvers.find(item => item.id === action.id);
    return !offensive(maneuver?.tags) && !includesAttack(maneuver?.effects ?? []);
  };
}
