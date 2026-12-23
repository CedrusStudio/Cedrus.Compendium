export const equipmentKinds = ['weapons', 'armors', 'shields', 'inventory', 'mounts'] as const;
export type EquipmentKind = typeof equipmentKinds[number];

export const equipmentLimits: Record<EquipmentKind, number> = {
  weapons: 10, armors: 10, shields: 10, inventory: 100, mounts: 10,
};

export type EquipmentMembership = Record<`${EquipmentKind}Ids`, string[]>;

export type PowerMembershipSnapshot = {
  id: string;
  name: string;
  type: string;
  level: number;
  bonus: number;
  essence: number;
  description: string | null;
  powerSpecificationId: string;
  spellsIds: string[];
};

/** Membership as returned by persistence, kept separately from editable relation data. */
export type CharacterMembershipSnapshot = EquipmentMembership & {
  raceId: string | null;
  powers: PowerMembershipSnapshot[];
  perksIds: string[];
  maneuversIds: string[];
  stancesIds: string[];
  statesIds: string[];
  spellsIds: string[];
  powerSpecificationsIds: string[];
};

export const membershipKinds = ['maneuvers', 'perks', 'stances', 'states'] as const;
export type MembershipKind = typeof membershipKinds[number];

/** Read-only counts computed while the direct IDs and loaded catalog rows are available. */
export type DuelMembership = Partial<Record<MembershipKind, {
  resolved: number;
  unresolved: number;
  /** Extra occurrences of an identical ID on the character card. */
  duplicates: number;
  reverseChecked: number;
  directWithoutReverse: number;
  /** Loaded catalog rows that are missing from the card's direct links. */
  outsideDirect: number;
}>>;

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

export type CharacterPowerResult = {
  characterId: string;
  powerId: string;
  changed: boolean;
};

export type SpellMembership = Pick<CharacterMembershipSnapshot, 'powers' | 'spellsIds' | 'powerSpecificationsIds'>;

export type CharacterPowerSpellResult = {
  characterId: string;
  powerId: string;
  spellId: string;
  present: boolean;
  changed: boolean;
};

export function snapshotPower(power: PowerMembershipSnapshot): PowerMembershipSnapshot {
  return {
    id: power.id, name: power.name, type: power.type, level: power.level, bonus: power.bonus,
    essence: power.essence, description: power.description ?? null, powerSpecificationId: power.powerSpecificationId,
    spellsIds: power.spellsIds ?? [],
  };
}

export function referencedPowerSpecifications(powers: readonly Pick<PowerMembershipSnapshot, 'powerSpecificationId'>[]): Set<string> {
  return new Set(powers.map(power => power.powerSpecificationId));
}

export function referencedPowerSpells(powers: readonly Pick<PowerMembershipSnapshot, 'spellsIds'>[]): Set<string> {
  return new Set(powers.flatMap(power => power.spellsIds ?? []));
}

export function membershipSnapshot(character: Partial<CharacterMembershipSnapshot>): CharacterMembershipSnapshot {
  return {
    raceId: character.raceId ?? null,
    powers: (character.powers ?? []).map(snapshotPower),
    perksIds: character.perksIds ?? [], maneuversIds: character.maneuversIds ?? [],
    stancesIds: character.stancesIds ?? [], statesIds: character.statesIds ?? [],
    spellsIds: character.spellsIds ?? [], powerSpecificationsIds: character.powerSpecificationsIds ?? [],
    weaponsIds: character.weaponsIds ?? [], armorsIds: character.armorsIds ?? [], shieldsIds: character.shieldsIds ?? [],
    inventoryIds: character.inventoryIds ?? [], mountsIds: character.mountsIds ?? [],
  };
}
