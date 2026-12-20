import { useRef } from 'react';
import type { Character } from '@/domain/characters/Character';
import type { CombatDto } from '@/persistence/schemas/characters/combat/combatSchema';
import type { DetailsDto } from '@/persistence/schemas/characters/headerSchema';
import { getStoredApiKey } from '@/lib/apiKeyStorage';
import { displayedText as t } from '@/common/translations';
import type { EquipmentDto } from '@/persistence/schemas/characters/equipment/equipmentSchema';
import type { CharacterMembershipSnapshot } from '@/domain/characters/characterMembership';
import client from '@/infrastructure/clients/charactersClient';

type Section = 'combat' | 'details' | 'equipment';

function expectedFor(section: Section, snapshot: CharacterMembershipSnapshot) {
  const { perksIds, raceId, weaponsIds, armorsIds, shieldsIds, inventoryIds, mountsIds, ...combat } = snapshot;
  switch (section) {
    case 'details': return { perksIds, raceId };
    case 'equipment': return { weaponsIds, armorsIds, shieldsIds, inventoryIds, mountsIds };
    case 'combat': return combat;
  }
}

/** Never replace the original snapshot on a background refetch of an open draft. */
export function useMembershipGuardedUpdate(character: Character, section: Section) {
  const snapshot = useRef(character.membershipSnapshot);
  const owner = useRef({ id: character.id, key: getStoredApiKey() });
  return async (id: string, data: CombatDto | DetailsDto | EquipmentDto) => {
    const current = () => owner.current.id === id && owner.current.key === getStoredApiKey();
    if (!snapshot.current || !current()) throw new Error(t.compendium_stale_draft);
    const next = await client.updateMembershipSection(id, section, data, expectedFor(section, snapshot.current));
    if (!current()) throw new Error(t.compendium_stale_draft);
    snapshot.current = next;
  };
}
