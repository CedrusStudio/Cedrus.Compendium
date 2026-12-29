import { anyOfValues, type SearchEntityPayload } from '@/common/global/SearchPayloads';
import type { Character } from '@/domain/characters/Character';

export type CharacterOwnedKind = 'stances' | 'states' | 'maneuvers' | 'perks' | 'spells' | 'powerSpecifications' | 'races' | 'weapons' | 'armors' | 'shields' | 'inventory' | 'mounts';
export type OwnedFilter = { values: string[] };

export function ownedFilterFor(character: Character, kind: CharacterOwnedKind): OwnedFilter {
  let ids: string[];
  switch (kind) {
    case 'stances': case 'states': case 'maneuvers': case 'perks': ids = character[kind].map(item => item.id); break;
    case 'spells': ids = character.powers.flatMap(power => power.spells.map(item => item.id)); break;
    case 'powerSpecifications': ids = character.powers.map(power => power.powerSpecificationId); break;
    case 'races': ids = character.race ? [character.race.id] : []; break;
    default: ids = character.equipment[kind].map(item => item.id);
  }
  return { values: [...new Set(ids)].sort() };
}

/** Exact IDs compose with name, grade, tags and requirements before pagination. */
export function narrowToOwned(query: SearchEntityPayload, owned: OwnedFilter | null): void {
  if (!owned) return;
  query.search = { ...query.search, id: anyOfValues(owned.values) };
}

export function ownedFilterKey(owned: OwnedFilter | null): string {
  return owned ? JSON.stringify([...new Set(owned.values)].sort()) : '';
}

export function catalogCharacterScopeKey(
  characterId = '',
  apiKey = '',
  active = false,
  filter: OwnedFilter | null = null,
): string {
  return JSON.stringify([characterId, apiKey, active, ownedFilterKey(filter)]);
}
