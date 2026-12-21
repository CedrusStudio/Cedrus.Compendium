"use client";

import { readEventPerks } from "@/domain/characters/combat/complexRules";
import { Character } from "@/domain/characters/Character";
import OffenseCard from "@/application/characters/combat/offense/OffenseCard";
import ModesCard from "@/application/characters/combat/ModesCard";
import ManeuversCard from "@/application/characters/combat/ManeuversCard";
import PowerCard from "@/application/characters/combat/power/PowerCard";
import { Activity, useCallback, useMemo, useState } from "react";
import CombatVitals from "@/application/characters/combat/CombatVitals";
import { CombatRoundControls, CombatRoundProvider, useCombatRound } from "@/application/characters/combat/CombatRound";
import { applyActiveBuffProfile } from "@/domain/characters/buffs/applyBuffProfile";
import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import { calculateTotalHealth } from "@/domain/characters/combat/Health";
import charactersClient from "@/infrastructure/clients/charactersClient";
import { createCharacterCacheKeys } from "@/application/characters/edit/editFormConstants";
import { useFormMutation } from "@/infrastructure/hooks/useFormMutation";
import { BuffsDto } from "@/persistence/schemas/characters/buffs/buffsSchema";

type ActiveModifierProfileIdsFieldName = 'activeBuffProfileIds' | 'activeStanceModifierProfileIds' | 'activeStateModifierProfileIds' | 'activeOtherModifierProfileIds';

type CombatViewProps =
{
  character: Character;
  weaponFocus?: number;
  selectedStanceId?: string;
  selectedStateId?: string;
  onSelectedStanceIdChange?: (modeId: string | undefined) => void;
  onSelectedStateIdChange?: (modeId: string | undefined) => void;
};

export default function CombatView(props: CombatViewProps)
{
  return <CombatViewSession key={props.character.id} {...props} />;
}

function CombatViewSession(props: CombatViewProps)
{
  const { character } = props;
  const [stanceSelection, setStanceSelection] = useState<{ id?: string }>();
  const [stateSelection, setStateSelection] = useState<{ id?: string }>();
  const savedStanceId = character.stanceModifierProfiles.find(profile =>
    character.activeStanceModifierProfileIds.includes(profile.id)
    && character.stances.some(stance => stance.id === profile.linkedEntityId))?.linkedEntityId;
  const savedStateId = character.stateModifierProfiles.find(profile =>
    character.activeStateModifierProfileIds.includes(profile.id)
    && character.states.some(state => state.id === profile.linkedEntityId))?.linkedEntityId;
  const selectedStanceId = stanceSelection ? stanceSelection.id : props.selectedStanceId ?? savedStanceId;
  const selectedStateId = stateSelection ? stateSelection.id : props.selectedStateId ?? savedStateId;

  function setStance(id: string | undefined)
  {
    setStanceSelection({ id });
    props.onSelectedStanceIdChange?.(id);
  }

  function setState(id: string | undefined)
  {
    setStateSelection({ id });
    props.onSelectedStateIdChange?.(id);
  }

  const [staggered, setStaggered] = useState(false);
  const [stunned, setStunned] = useState(false);
  const [turnsAtOrBelowZero, setTurnsAtOrBelowZero] = useState(0);
  const [vitals, setVitals] = useState<{ hp: number; barrier: number }>();
  const effectiveCharacter = useMemo(() =>
  {
    const activeStanceModifierProfileIds = staggered || stunned
      ? []
      : character.activeStanceModifierProfileIds.filter(id =>
        character.stanceModifierProfiles.some(profile =>
          profile.id === id && (!profile.linkedEntityId || profile.linkedEntityId === selectedStanceId)));
    const activeStateModifierProfileIds = character.activeStateModifierProfileIds.filter(id =>
      character.stateModifierProfiles.some(profile =>
        profile.id === id && (!profile.linkedEntityId || profile.linkedEntityId === selectedStateId)));
    return applyActiveBuffProfile({ ...character, activeStanceModifierProfileIds, activeStateModifierProfileIds });
  }, [character, selectedStanceId, selectedStateId, staggered, stunned]);
  const hp = vitals?.hp ?? calculateTotalHealth(
    effectiveCharacter.health,
    effectiveCharacter.characteristics.constitution,
    effectiveCharacter.attributes.fortitude,
  );
  const canFight = canKeepFighting(effectiveCharacter.health, hp, turnsAtOrBelowZero);
  const actionRestriction = stunned || !canFight ? "all" : staggered ? "maneuvers" : undefined;

  const handleVitalsChange = useCallback((next: { hp: number; barrier: number }) =>
  {
    setVitals(next);
    if (next.hp > 0) setTurnsAtOrBelowZero(0);
  }, []);

  function endTurn()
  {
    if (hp <= 0) setTurnsAtOrBelowZero(previous => previous + 1);
    setStaggered(false);
    setStunned(false);
  }

  function resetCombat()
  {
    setStaggered(false);
    setStunned(false);
    setTurnsAtOrBelowZero(0);
    setVitals(undefined);
    setStance(undefined);
    setState(undefined);
  }

  return (
    <CombatRoundProvider actionRestriction={actionRestriction} onEndTurn={endTurn} onReset={resetCombat}>
      <section aria-label="Stan w walce" className="mb-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={staggered} onChange={event => setStaggered(event.target.checked)} />
          Oszołomienie
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={stunned} onChange={event => setStunned(event.target.checked)} />
          Ogłuszenie
        </label>
        {hp <= 0 && (
          <span role="status">
            {canFight ? `Pozostałe tury walki: ${Math.max(0, effectiveCharacter.health.lethalRounds - turnsAtOrBelowZero)}` : "Postać nie może walczyć"}
          </span>
        )}
      </section>
      <CombatViewContent
        {...props}
        effectiveCharacter={effectiveCharacter}
        selectedStanceId={selectedStanceId}
        onSelectedStanceIdChange={setStance}
        selectedStateId={selectedStateId}
        onSelectedStateIdChange={setState}
        staggered={staggered}
        disabledActions={stunned || !canFight}
        onVitalsChange={handleVitalsChange}
      />
    </CombatRoundProvider>
  );
}

type CombatViewContentProps = CombatViewProps & {
  effectiveCharacter: Character;
  staggered: boolean;
  disabledActions: boolean;
  onVitalsChange: (vitals: { hp: number; barrier: number }) => void;
};

function CombatViewContent({
  character, effectiveCharacter, weaponFocus, selectedStanceId, selectedStateId,
  onSelectedStanceIdChange, onSelectedStateIdChange, staggered, disabledActions, onVitalsChange,
}: CombatViewContentProps)
{
  const { round, resetCount, hasActed, turnEnded } = useCombatRound();
  const modesLocked = disabledActions || hasActed || turnEnded;
  const hasStances = character.stances.length > 0;
  const hasStates = character.states.length > 0;
  const hasSplitModesLayout = hasStances && hasStates;

  const { handleSubmit, isPending } = useFormMutation<BuffsDto>
  (
    async (data) => await charactersClient.updateBuffs(character.id, data),
    {
      invalidateOnSuccess: createCharacterCacheKeys(character.id),
      toastPosition: 'bottom-left',
    }
  );

  const linkedStanceProfiles = createLinkedModeProfiles
  (
    character,
    character.stanceModifierProfiles,
    'activeStanceModifierProfileIds',
    selectedStanceId,
    handleSubmit,
    isPending,
  );

  const linkedStateProfiles = createLinkedModeProfiles
  (
    character,
    character.stateModifierProfiles,
    'activeStateModifierProfileIds',
    selectedStateId,
    handleSubmit,
    isPending,
  );

  // Mode ids that have at least one linked wzmocnienie — surfaced in the picker.
  const stanceLinkedModeIds = collectLinkedModeIds(character.stanceModifierProfiles);
  const stateLinkedModeIds = collectLinkedModeIds(character.stateModifierProfiles);

  return (
    <div className='flex flex-col gap-3'>

      <CombatVitals
        key={resetCount}
        character={effectiveCharacter}
        round={round}
        staggered={staggered}
        disabledGuards={disabledActions}
        onVitalsChange={onVitalsChange}
      />
      <CombatRoundControls />

      {
        (hasStances || hasStates) && (
          <div className={hasSplitModesLayout ? "flex flex-col gap-3 lg:grid lg:grid-cols-2" : "flex flex-col gap-3"}>
            {
              hasStances && (
                <ModesCard
                  name="Postawy"
                  modes={character.stances}
                  selectedModeId={selectedStanceId}
                  disabled={modesLocked || staggered}
                  onSelectedModeIdChange={onSelectedStanceIdChange}
                  linkedProfiles={linkedStanceProfiles}
                  linkedModeIds={stanceLinkedModeIds}
                />
              )
            }
            {
              hasStates && (
                <ModesCard
                  name="Stany"
                  modes={character.states}
                  selectedModeId={selectedStateId}
                  disabled={modesLocked}
                  onSelectedModeIdChange={onSelectedStateIdChange}
                  linkedProfiles={linkedStateProfiles}
                  linkedModeIds={stateLinkedModeIds}
                />
              )
            }
          </div>
        )
      }

      <Activity mode={effectiveCharacter.offenses.length > 0 ? "visible" : "hidden"}>
        <div className="lg:col-span-2 flex w-full">
          <OffenseCard key={resetCount} offenses={effectiveCharacter.offenses} defaultOffenseId={effectiveCharacter.defaultOffenseId} weaponFocus={weaponFocus} staggered={staggered} followUpStrike={readEventPerks(character.perks).ranks.followUpStrike} />
        </div>
      </Activity>

      {
        character.maneuvers.length > 0 && <ManeuversCard maneuvers={character.maneuvers} />
      }

      {
        character.powers.map(power => <PowerCard power={power} key={power.id} />)
      }

    </div>
  );
};

function createLinkedModeProfiles(
  character: Character,
  profiles: Character['stanceModifierProfiles'] | Character['stateModifierProfiles'],
  activeIdsFieldName: ActiveModifierProfileIdsFieldName,
  selectedModeId: string | undefined,
  handleSubmit: (data: BuffsDto) => void,
  isPending: boolean,
)
{
  if (!selectedModeId)
  {
    return [];
  }

  return profiles
    .filter(profile => profile.linkedEntityId === selectedModeId)
    .map(profile => ({
      id: profile.id,
      name: profile.name,
      isActive: character[activeIdsFieldName].includes(profile.id) || isPending,
      onApply: () => handleSubmit(createBuffsPayload(character,
      {
        [activeIdsFieldName]: character[activeIdsFieldName].includes(profile.id)
          ? character[activeIdsFieldName]
          : [...character[activeIdsFieldName], profile.id],
      })),
      onWithdraw: () => handleSubmit(createBuffsPayload(character,
      {
        [activeIdsFieldName]: character[activeIdsFieldName].filter(activeId => activeId !== profile.id),
      })),
    }));
}

function collectLinkedModeIds(profiles: Character['stanceModifierProfiles'] | Character['stateModifierProfiles']): string[]
{
  return [...new Set(profiles.map(profile => profile.linkedEntityId).filter((id): id is string => Boolean(id)))];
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
