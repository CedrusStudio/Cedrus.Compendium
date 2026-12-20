export const equipmentKinds = ['weapons', 'armors', 'shields', 'inventory', 'mounts'] as const;
export type EquipmentKind = typeof equipmentKinds[number];

export const equipmentLimits: Record<EquipmentKind, number> = {
  weapons: 10, armors: 10, shields: 10, inventory: 100, mounts: 10,
};

export type EquipmentMembership = Record<`${EquipmentKind}Ids`, string[]>;

/** IDs as returned by persistence, kept separately from editable relation data. */
export type CharacterMembershipSnapshot = EquipmentMembership & {
  raceId: string | null;
  perksIds: string[];
  maneuversIds: string[];
  stancesIds: string[];
  statesIds: string[];
  spellsIds: string[];
  powerSpecificationsIds: string[];
};

export const membershipKinds = ['maneuvers', 'perks', 'stances', 'states'] as const;
export type MembershipKind = typeof membershipKinds[number];

export const compendiumMembershipKinds = [...membershipKinds, ...equipmentKinds] as const;
export type CompendiumMembershipKind = typeof compendiumMembershipKinds[number];

const equipmentKindSet = new Set<CompendiumMembershipKind>(equipmentKinds);
export function isEquipmentKind(kind: CompendiumMembershipKind): kind is EquipmentKind {
  return equipmentKindSet.has(kind);
}

export const membershipLimits: Record<MembershipKind, number> = {
  maneuvers: 100, perks: 500, stances: 20, states: 20,
};

export type MembershipResult = {
  characterId: string;
  kind: CompendiumMembershipKind;
  entityId: string;
  present: boolean;
  changed: boolean;
};

export type CharacterRaceResult = {
  characterId: string;
  raceId: string | null;
  changed: boolean;
};

export function membershipSnapshot(character: Partial<CharacterMembershipSnapshot>): CharacterMembershipSnapshot {
  return {
    raceId: character.raceId ?? null,
    perksIds: character.perksIds ?? [], maneuversIds: character.maneuversIds ?? [],
    stancesIds: character.stancesIds ?? [], statesIds: character.statesIds ?? [],
    spellsIds: character.spellsIds ?? [], powerSpecificationsIds: character.powerSpecificationsIds ?? [],
    weaponsIds: character.weaponsIds ?? [], armorsIds: character.armorsIds ?? [], shieldsIds: character.shieldsIds ?? [],
    inventoryIds: character.inventoryIds ?? [], mountsIds: character.mountsIds ?? [],
  };
}
