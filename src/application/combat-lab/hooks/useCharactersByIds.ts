"use client";

/**
 * The batch endpoint requires an API key. For visitors, reuse the picker's
 * access-scoped single-card queries and the same public visibility rules.
 */

import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { characterByIdOptions } from "@/application/characters/hooks/useCharacterById";
import { toCharacter, type CharacterWithRelations } from "@/persistence/mappings/characterMapping";
import { charactersByIdsKey } from "@/persistence/cacheKeys";
import charactersClient from "@/infrastructure/clients/charactersClient";
import { useApiKey } from "@/common/hooks/useApiKey";
import type { Character } from "@/domain/characters/Character";

function publicRoster(results: { data?: CharacterWithRelations | null; isLoading: boolean }[])
{
  return {
    characters: results.flatMap(({ data }) => data ? [toCharacter(data)] : []),
    isLoading: results.some(result => result.isLoading),
  };
}

export function useCharactersByIds(ids: string[]): { byId: Map<string, Character>; isLoading: boolean }
{
  const { apiKey, isLoaded } = useApiKey();
  const sorted = useMemo(() => [...new Set(ids)].sort(), [ids]);
  const visible = useQueries({
    queries: isLoaded && !apiKey ? sorted.map(id => characterByIdOptions(id, apiKey, isLoaded)) : [],
    combine: publicRoster,
  });

  const { data, isLoading } = useQuery<Character[]>({
    queryKey: [charactersByIdsKey, sorted, apiKey ?? ""],
    queryFn: async ({ signal }) =>
    {
      if (sorted.length === 0) return [];
      return charactersClient.getByIds(sorted, { apiKey, signal });
    },
    enabled: isLoaded && !!apiKey && sorted.length > 0,
    staleTime: 5_000,
  });

  const cards = apiKey ? data : visible.characters;
  const byId = useMemo(() => new Map(isLoaded ? cards?.map(c => [c.id, c]) : []), [cards, isLoaded]);
  return { byId, isLoading: !isLoaded || (apiKey ? isLoading : visible.isLoading) };
}
