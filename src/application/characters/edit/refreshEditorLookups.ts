import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import type { CharacterTabs } from '@/common/tabsUtils';
import { isOwningEntity } from '@/common/global/owningEntity';
import { equipmentKinds } from '@/domain/characters/characterMembership';
import { getStoredApiKey } from '@/lib/apiKeyStorage';
import { isCharacterBatchFor, matchesCharacterAccess, owningCharactersKey } from '@/persistence/cacheKeys';
import { createCharacterCacheKeys } from './editFormConstants';

function affectedOwners(tab: CharacterTabs, [prefix, entity]: QueryKey) {
  if (prefix !== owningCharactersKey || typeof entity !== 'string' || !isOwningEntity(entity)) return false;
  const equipment = equipmentKinds.some(kind => kind === entity);
  switch (tab) {
    // A rename or visibility change affects every reverse lookup, including cached empty results.
    case 'character': return true;
    case 'equipment': return equipment;
    case 'combat': return !equipment && entity !== 'perks';
    default: return false;
  }
}

export function refreshEditorLookups(client: QueryClient, id: string, tab: CharacterTabs, apiKey: string | null) {
  const cache = client.getQueryCache();
  const characterKeys = createCharacterCacheKeys(id);
  const refresh = new Set<Query>();
  const currentKey = getStoredApiKey();
  for (const query of cache.getAll()) {
    const key = query.queryKey;
    const cardOrList = typeof key[0] === 'string' && characterKeys.includes(key[0]);
    if (!cardOrList && !isCharacterBatchFor(key, id) && !affectedOwners(tab, key)) continue;

    const current = matchesCharacterAccess(key, currentKey);
    // Keep the editor draft mounted. If the account changed, preserve its open view
    // while replacing any in-flight read that could predate the commit.
    if (cardOrList || (currentKey !== apiKey && current && query.isActive())) {
      void query.cancel({ revert: true });
      query.invalidate();
    } else {
      // A late first read must not restore removed owners. Closed drawers stay lazy.
      if (query.getObserversCount() === 0) cache.remove(query);
      else query.reset();
    }
    if (current) refresh.add(query);
  }

  if (getStoredApiKey() === currentKey) {
    void client.refetchQueries({ type: 'active', predicate: query => refresh.has(query) });
  }
}
