export const profileGroups = ['buffProfiles', 'stanceModifierProfiles', 'stateModifierProfiles', 'otherModifierProfiles'] as const;

type ProfileGroup = typeof profileGroups[number];
type ProfileLink = { id: string; linkedEntityId?: string | null };
type Profiles = Record<ProfileGroup, readonly ProfileLink[]>;
type ModeIds = { stancesIds: readonly string[]; statesIds: readonly string[] };

export function hasProfileLinks(profiles: Profiles) {
  return profileGroups.some(group => profiles[group].some(profile => profile.linkedEntityId));
}

/** A form may keep an old unresolved link on the same profile, never move or recreate it. */
export function validProfileLinks(profiles: Profiles, modes: ModeIds, previous?: Profiles) {
  return profileGroups.every(group => profiles[group].every(({ id, linkedEntityId: target }) => {
    if (!target || previous?.[group].some(p => p.id === id && p.linkedEntityId === target)) return true;
    if (group === 'stanceModifierProfiles') return modes.stancesIds.includes(target);
    if (group === 'stateModifierProfiles') return modes.statesIds.includes(target);
    return modes.stancesIds.includes(target) || modes.statesIds.includes(target);
  }));
}
