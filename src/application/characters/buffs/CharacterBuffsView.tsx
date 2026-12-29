"use client";

import type { CombatModes } from '@/application/characters/combat/CombatView';
import type { Character } from '@/domain/characters/Character';
import type { BuffProfile } from '@/domain/characters/buffs/BuffProfile';
import { excludedStanceIds, savedCombatModes } from '@/domain/characters/combat/sheetModeRules';
import { createBuffsPayload, useProfileMutation } from './useProfileMutation';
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
  const { handleSubmit, isPending } = useProfileMutation(character.id);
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
    <section className='w-full min-w-0 space-y-6 py-2'>
      {isPending && <p role='status' className='text-sm text-muted-foreground'>Zapisywanie profili…</p>}
      {active.length > 0 ? (
        <section>
          <h2 className='text-lg font-bold'>
            Aktywne profile <span className='text-sm font-normal text-muted-foreground'>· {active.length}</span>
          </h2>
          <ul className='mt-2 divide-y border-t'>
            {active.map(({ category, entry }) => renderProfile(category, entry))}
          </ul>
        </section>
      ) : (
        <p className='text-sm text-muted-foreground'>Brak aktywnych profili.</p>
      )}

      {available.length > 0 && (
        <section className='space-y-2'>
          <h2 className='text-lg font-bold'>Dostępne profile</h2>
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
