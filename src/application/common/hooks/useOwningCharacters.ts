"use client";

import { useQuery } from "@tanstack/react-query";
import { owningCharactersKey } from "@/persistence/cacheKeys";
import charactersClient from "@/infrastructure/clients/charactersClient";
import { useApiKey } from "@/common/hooks/useApiKey";
import { type OwningEntity, type OwningCharacter } from "@/common/global/owningEntity";

/**
 * Reverse lookup for the "Posiadane przez postacie" section. Lazy: pass
 * `enabled` (e.g. only once the section is expanded) to avoid fetching for
 * every compendium row on mount.
 */
export function useOwningCharacters(entity: OwningEntity, id: string, enabled: boolean)
{
  const { apiKey, isLoaded } = useApiKey();

  return useQuery<OwningCharacter[]>({
    queryKey: [owningCharactersKey, entity, id, apiKey],
    queryFn: ({ signal }) => charactersClient.getOwningCharacters(entity, id, { apiKey, signal }),
    enabled: isLoaded && enabled && Boolean(id),
    staleTime: 10_000,
  });
}
