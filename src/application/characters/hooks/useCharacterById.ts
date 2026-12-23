"use client";

import { useMemo } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { createCharacterByIdKey } from '@/persistence/cacheKeys';
import client from '@/infrastructure/clients/searchClient';
import { characterQueryById } from '@/infrastructure/searchQueries/characters/characterQueryById';
import { type CharacterWithRelations, toCharacter } from '@/persistence/mappings/characterMapping';
import { useApiKey } from '@/common/hooks/useApiKey';

export function characterByIdOptions(id: string | undefined, apiKey: string | null, isLoaded: boolean) {
  return queryOptions({
    queryKey: createCharacterByIdKey(id ?? '', apiKey),
    queryFn: ({ signal }) => client.searchById<CharacterWithRelations | null>(id!, characterQueryById, { apiKey, signal }),
    enabled: Boolean(id) && isLoaded,
    staleTime: 5_000,
  });
}

export function useCharacterById(id: string | undefined) {
  const { apiKey, isLoaded } = useApiKey();
  const query = useQuery(characterByIdOptions(id, apiKey, isLoaded));
  const character = useMemo(() => query.data ? toCharacter(query.data) : null, [query.data]);
  return { ...query, character };
}
