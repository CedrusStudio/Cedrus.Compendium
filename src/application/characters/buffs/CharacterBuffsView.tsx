"use client";

import { createCharacterCacheKeys } from '@/application/characters/edit/editFormConstants';
import type { CombatModes } from '@/application/characters/combat/CombatView';
import type { Character } from '@/domain/characters/Character';
import type { BuffProfile } from '@/domain/characters/buffs/BuffProfile';
import { excludedStanceIds, savedCombatModes } from '@/domain/characters/combat/sheetModeRules';
import client from '@/infrastructure/clients/charactersClient';
import { useFormMutation } from '@/infrastructure/hooks/useFormMutation';
import { getStoredApiKey } from '@/lib/apiKeyStorage';
import { createCharacterByIdKey } from '@/persistence/cacheKeys';
import type { CharacterWithRelations } from '@/persistence/mappings/characterMapping';
import { useQueryClient } from '@tanstack/react-query';
import type { BuffsDto } from '@/persistence/schemas/characters/buffs/buffsSchema';
import BuffProfileRow from './BuffProfileRow';

type CharacterBuffsViewProps =
{
  character: Character;
  selectedStanceId?: string;
  selectedStateId?: string;
  combatModes?: CombatModes;
};

type ModifierProfilesFieldName = 'buffProfiles' | 'stanceModifierProfiles' | 'stateModifierProfiles' | 'otherModifierProfiles';
type ActiveModifierProfileIdsFieldName = 'activeBuffProfileIds' | 'activeStanceModifierProfileIds' | 'activeStateModifierProfileIds' | 'activeOtherModifierProfileIds';

type ModifierCategory =
{
  title: string;
  label: string;
  profilesFieldName: ModifierProfilesFieldName;
  activeIdsFieldName: ActiveModifierProfileIdsFieldName;
  linkedMode?: 'stance' | 'state';
};

const modifierCategories: ModifierCategory[] =
[
  {
    title: 'Wzmocnienia',
    label: 'Wzmocnienie',
    profilesFieldName: 'buffProfiles',
    activeIdsFieldName: 'activeBuffProfileIds',
  },
  {
    title: 'Postawy',
    label: 'Postawa',
    profilesFieldName: 'stanceModifierProfiles',
    activeIdsFieldName: 'activeStanceModifierProfileIds',
    linkedMode: 'stance',
  },
  {
    title: 'Stany',
    label: 'Stan',
    profilesFieldName: 'stateModifierProfiles',
    activeIdsFieldName: 'activeStateModifierProfileIds',
    linkedMode: 'state',
  },
  {
    title: 'Inne',
    label: 'Inne',
    profilesFieldName: 'otherModifierProfiles',
    activeIdsFieldName: 'activeOtherModifierProfileIds',
  },
];

type ProfileEntry = { profile: BuffProfile; isSavedActive: boolean };

export default function CharacterBuffsView
(
  { character, selectedStanceId, selectedStateId, combatModes }: CharacterBuffsViewProps
)
{
  const queryClient = useQueryClient();
  const [charactersKey] = createCharacterByIdKey(character.id);
  const { handleSubmit, isPending } = useFormMutation<BuffsDto>
  (
    async data => {
      const queryKey = createCharacterByIdKey(character.id, getStoredApiKey());
      await client.updateBuffs(character.id, data);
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
      invalidateOnSuccess: createCharacterCacheKeys(character.id).filter(key => key !== charactersKey),
      toastPosition: 'bottom-left',
    }
  );

  const savedModes = combatModes ? undefined : savedCombatModes(character);
  const modes = combatModes ?? {
    stanceId: selectedStanceId ?? savedModes?.stanceId,
    stateId: selectedStateId ?? savedModes?.stateId,
    stanceSuspended: false,
  };
  const excludedStances = excludedStanceIds(character, modes.stateId);

  const groups = modifierCategories.map(category => {
    const activeIds = new Set(character[category.activeIdsFieldName]);
    return {
      category,
      entries: character[category.profilesFieldName].map(profile => ({
        profile,
        isSavedActive: activeIds.has(profile.id),
      })),
    };
  });

  const active = groups.flatMap(({ category, entries }) =>
    entries.filter(entry => entry.isSavedActive).map(entry => ({ category, entry })),
  );
  const available = groups.map(({ category, entries }) => ({
    category,
    entries: entries.filter(entry => !entry.isSavedActive),
  })).filter(group => group.entries.length > 0);

  if (active.length === 0 && available.length === 0)
  {
    return <p className='py-3 text-sm text-muted-foreground'>Brak profili modyfikacji.</p>;
  }

  function renderProfile(category: ModifierCategory, { profile, isSavedActive }: ProfileEntry)
  {
    const mode = describeProfileMode(character, category.linkedMode, profile.linkedEntityId, modes, excludedStances);

    return (
      <BuffProfileRow
        key={`${category.profilesFieldName}-${profile.id}`}
        profile={profile}
        categoryLabel={isSavedActive ? category.label : undefined}
        linkedModeName={mode?.name}
        modeNotice={mode?.notice}
        isSavedActive={isSavedActive}
        isPending={isPending}
        onToggle={() => {
          const activeIds = character[category.activeIdsFieldName];
          handleSubmit(createBuffsPayload(character, {
            [category.activeIdsFieldName]: isSavedActive
              ? activeIds.filter(id => id !== profile.id)
              : [...activeIds, profile.id],
          }));
        }}
      />
    );
  }

  return (
    <section className='min-w-0 space-y-4 py-2'>
      {active.length > 0 ? (
        <section>
          <h2 className='font-semibold'>
            Aktywne profile <span className='text-sm font-normal text-muted-foreground'>· {active.length}</span>
          </h2>
          <ul className='mt-1 divide-y'>
            {active.map(({ category, entry }) => renderProfile(category, entry))}
          </ul>
        </section>
      ) : (
        <p className='text-sm text-muted-foreground'>Brak aktywnych profili.</p>
      )}

      {available.length > 0 && (
        <section className='space-y-2'>
          <h2 className='font-semibold'>Dostępne profile</h2>
          {available.map(({ category, entries }) => (
            <section key={category.profilesFieldName} className='border-t pt-2'>
              <h3 className='text-sm font-medium text-muted-foreground'>{category.title}</h3>
              <ul className='divide-y'>
                {entries.map(entry => renderProfile(category, entry))}
              </ul>
            </section>
          ))}
        </section>
      )}
    </section>
  );
}

function describeProfileMode
(
  character: Character,
  linkedMode: ModifierCategory['linkedMode'],
  linkedEntityId: string | undefined,
  modes: CombatModes,
  excludedStances: string[],
): { name?: string; notice?: string } | undefined
{
  if (!linkedMode) return;

  const isStance = linkedMode === 'stance';
  if (!linkedEntityId)
  {
    return isStance && modes.stanceSuspended ? { notice: 'Postawa zawieszona' } : undefined;
  }

  const linkedEntity = (isStance ? character.stances : character.states).find(mode => mode.id === linkedEntityId);
  if (!linkedEntity)
  {
    return { notice: isStance ? 'Brak powiązanej postawy' : 'Brak powiązanego stanu' };
  }

  const { name } = linkedEntity;
  if (isStance && excludedStances.includes(linkedEntityId))
  {
    return { name, notice: 'Postawa wykluczona przez stan' };
  }

  if (linkedEntityId !== (isStance ? modes.stanceId : modes.stateId))
  {
    return { name, notice: isStance ? 'Wymaga wyboru postawy' : 'Wymaga wyboru stanu' };
  }

  return { name, notice: isStance && modes.stanceSuspended ? 'Postawa zawieszona' : undefined };
}

function createBuffsPayload(character: Character, overrides: Partial<BuffsDto>): BuffsDto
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
