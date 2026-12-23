import type { Character } from "@/domain/characters/Character";
import { getActiveModifierProfiles } from "@/domain/characters/buffs/applyBuffProfile";
import type { BuffProfile } from "@/domain/characters/buffs/BuffProfile";

export type CombatProfileSource = { profile: BuffProfile; label: string; lifetime?: string };

export function combatProfileSources(character: Character): CombatProfileSource[]
{
  return getActiveModifierProfiles(character).map(({ source, profile }) =>
  {
    const linked = source === "stance" ? character.stances.find(mode => mode.id === profile.linkedEntityId)
      : source === "state" ? character.states.find(mode => mode.id === profile.linkedEntityId) : undefined;
    const label = linked ? `${linked.name} ${linked.grade} · ${profile.name}` : profile.name;
    const lifetime = source === "stance" ? "do zmiany postawy lub wyłączenia profilu"
      : source === "state" ? "do zmiany stanu lub wyłączenia profilu" : undefined;
    return { profile, label, lifetime };
  });
}
