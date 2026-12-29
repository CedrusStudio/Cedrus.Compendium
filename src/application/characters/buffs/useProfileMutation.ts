"use client";
import { createCharacterCacheKeys } from '@/application/characters/edit/editFormConstants';
import type { Character } from '@/domain/characters/Character';
import client from '@/infrastructure/clients/charactersClient';
import { useFormMutation } from '@/infrastructure/hooks/useFormMutation';
import { getStoredApiKey } from '@/lib/apiKeyStorage';
import { createCharacterByIdKey } from '@/persistence/cacheKeys';
import type { CharacterWithRelations } from '@/persistence/mappings/characterMapping';
import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import type { BuffsDto } from '@/persistence/schemas/characters/buffs/buffsSchema';

// Both tabs replace all profile selections. Block a second write until the card is current.
export function useProfileMutation(characterId: string)
{
  const queryClient = useQueryClient();
  const [charactersKey] = createCharacterByIdKey(characterId);
  const mutationKey = ['characterProfiles', characterId];
  const pendingWrites = useIsMutating({ mutationKey, exact: true });
  const { handleSubmit, isPending } = useFormMutation<BuffsDto>
  (
    async data => {
      const queryKey = createCharacterByIdKey(characterId, getStoredApiKey());
      await client.updateBuffs(characterId, data);
      // Keep the confirmed selection in the originating cache even if the follow-up read fails.
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<CharacterWithRelations | null>(queryKey, current => current && ({
        ...current,
        activeBuffProfileIds: data.activeBuffProfileIds,
        activeStanceModifierProfileIds: data.activeStanceModifierProfileIds,
        activeStateModifierProfileIds: data.activeStateModifierProfileIds,
        activeOtherModifierProfileIds: data.activeOtherModifierProfileIds,
      }));
      await queryClient.invalidateQueries({ queryKey: [charactersKey] });
    },
    {
      mutationKey,
      invalidateOnSuccess: createCharacterCacheKeys(characterId).filter(key => key !== charactersKey),
      toastPosition: 'bottom-left',
    }
  );
  return { handleSubmit, isPending: isPending || pendingWrites > 0 };
}

export function createBuffsPayload(character: Character, overrides: Partial<BuffsDto>): BuffsDto
{
  return {
    buffProfiles: character.buffProfiles,
    activeBuffProfileIds: character.activeBuffProfileIds,
    stanceModifierProfiles: character.stanceModifierProfiles,
    activeStanceModifierProfileIds: character.activeStanceModifierProfileIds,
    stateModifierProfiles: character.stateModifierProfiles,
    activeStateModifierProfileIds: character.activeStateModifierProfileIds,
    otherModifierProfiles: character.otherModifierProfiles,
    activeOtherModifierProfileIds: character.activeOtherModifierProfileIds,
    ...overrides,
  };
}
