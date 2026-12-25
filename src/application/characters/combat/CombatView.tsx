"use client";

import { excludedStanceIds, stanceActionFilter } from "@/domain/characters/combat/sheetModeRules";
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
import { reviewedWarlord, warlordBonuses } from "@/domain/characters/combat/warlord";
import CombatPassives from "./CombatPassives";
import { combatProfileSources, type CombatProfileSource } from "@/application/common/combat/combatProfileSources";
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

function useSelectedProfiles(character: Character, selectedStanceId: string | undefined, selectedStateId: string | undefined, suspended: boolean)
{
  return useMemo(() =>
  {
    const activeStanceModifierProfileIds = suspended
      ? []
      : character.activeStanceModifierProfileIds.filter(id =>
        character.stanceModifierProfiles.some(profile =>
          profile.id === id && (!profile.linkedEntityId || profile.linkedEntityId === selectedStanceId)));
    const activeStateModifierProfileIds = character.activeStateModifierProfileIds.filter(id =>
      character.stateModifierProfiles.some(profile =>
        profile.id === id && (!profile.linkedEntityId || profile.linkedEntityId === selectedStateId)));
    const selected = { ...character, activeStanceModifierProfileIds, activeStateModifierProfileIds };
    return { effectiveCharacter: applyActiveBuffProfile(selected), profileSources: combatProfileSources(selected) };
  }, [character, selectedStanceId, selectedStateId, suspended]);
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
  const requestedStanceId = stanceSelection ? stanceSelection.id : props.selectedStanceId ?? savedStanceId;
  const selectedStateId = stateSelection ? stateSelection.id : props.selectedStateId ?? savedStateId;

  const excluded = excludedStanceIds(character, selectedStateId);
  const selectedStanceId = requestedStanceId && excluded.includes(requestedStanceId) ? undefined : requestedStanceId;
  // A conflicting pair can also arrive from the saved card. Never restore the excluded stance implicitly.
  if (requestedStanceId !== selectedStanceId) setStanceSelection({});

  function setStance(id: string | undefined)
  {
    if (id && excluded.includes(id)) return;
    setStanceSelection({ id });
    props.onSelectedStanceIdChange?.(id);
  }

  function setState(id: string | undefined)
  {
    if (selectedStanceId && excludedStanceIds(character, id).includes(selectedStanceId)) setStance(undefined);
    setStateSelection({ id });
    props.onSelectedStateIdChange?.(id);
  }

  const [staggered, setStaggered] = useState(false);
  const [stunned, setStunned] = useState(false);
  const [turnsAtOrBelowZero, setTurnsAtOrBelowZero] = useState(0);
  const [vitals, setVitals] = useState<{ hp: number; barrier: number }>();
  const { effectiveCharacter, profileSources } = useSelectedProfiles(character, selectedStanceId, selectedStateId, staggered || stunned);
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

  const allowAction = !staggered && !stunned ? stanceActionFilter(character, selectedStanceId) : undefined;
  return (
    <CombatRoundProvider actionRestriction={actionRestriction} allowAction={allowAction} onEndTurn={endTurn} onReset={resetCombat}>
      {excluded.length > 0 && (
        <p className="mb-2 text-xs">Aktywny stan wyklucza postawy: {character.stances.filter(s => excluded.includes(s.id)).map(s => s.name).join(", ")}. Po zmianie stanu wybierz postawę ponownie.</p>
      )}
      {allowAction && <p className="mb-2 text-xs">Postawa wyklucza atak oraz ofensywne manewry i zaklęcia. Przy braku oznaczenia sprawdź opis. Możesz reagować obronnie.</p>}
      {hp <= 0 && (
        <p role="status" className="mb-2 text-sm font-medium">
          {canFight ? `Pozostałe tury walki: ${Math.max(0, effectiveCharacter.health.lethalRounds - turnsAtOrBelowZero)}` : "Postać nie może walczyć"}
        </p>
      )}
      <CombatViewContent
        {...props}
        effectiveCharacter={effectiveCharacter}
        profileSources={profileSources}
        excludedStances={excluded}
        stanceSuspended={staggered || stunned}
        selectedStanceId={selectedStanceId}
        onSelectedStanceIdChange={setStance}
        selectedStateId={selectedStateId}
        onSelectedStateIdChange={setState}
        staggered={staggered}
        roundConditions={
          <div role="group" aria-label="Stan w walce" className="flex flex-wrap gap-1">
            <RoundCondition label="Oszołomienie" active={staggered} onChange={setStaggered} />
            <RoundCondition label="Ogłuszenie" active={stunned} onChange={setStunned} />
          </div>
        }
        disabledActions={stunned || !canFight}
        onVitalsChange={handleVitalsChange}
      />
    </CombatRoundProvider>
  );
}

function RoundCondition({ label, active, onChange }: { label: string; active: boolean; onChange: (value: boolean) => void })
{
  return (
    <label className="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-accent has-checked:bg-amber-500/15 has-checked:text-foreground">
      <input type="checkbox" className="size-3.5 accent-amber-500" checked={active} onChange={event => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

type CombatViewContentProps = CombatViewProps & {
  roundConditions: React.ReactNode;
  effectiveCharacter: Character;
  profileSources: CombatProfileSource[];
  excludedStances: string[];
  stanceSuspended: boolean;
  staggered: boolean;
  disabledActions: boolean;
  onVitalsChange: (vitals: { hp: number; barrier: number }) => void;
};

function CombatViewContent({
  character, effectiveCharacter, profileSources, stanceSuspended, excludedStances, weaponFocus, selectedStanceId, selectedStateId,
  onSelectedStanceIdChange, onSelectedStateIdChange, staggered, disabledActions, onVitalsChange, roundConditions,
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
  const eventPerks = readEventPerks(character.perks).ranks;
  const stance = character.stances.find(mode => mode.id === selectedStanceId);

  return (
    <div className='flex flex-col gap-3'>

      <CombatVitals
        key={resetCount}
        character={effectiveCharacter}
        baseDefenses={character.defenses}
        profileSources={profileSources}
        round={round}
        staggered={staggered}
        disabledGuards={disabledActions}
        onVitalsChange={onVitalsChange}
      />

      {
        (hasStances || hasStates) && (
          <div className={hasSplitModesLayout ? "flex flex-col gap-3 lg:grid lg:grid-cols-2" : "flex flex-col gap-3"}>
            {
              hasStances && (
                <ModesCard
                  name="Postawy"
                  modes={character.stances}
                  excluded={excludedStances}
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

      {stance && reviewedWarlord(stance) && <WarlordNote grade={stance.grade} suspended={stanceSuspended} />}

      <CombatRoundControls passives={<CombatPassives perks={character.perks} ranks={eventPerks} />}>
        {roundConditions}
      </CombatRoundControls>

      <Activity mode={effectiveCharacter.offenses.length > 0 ? "visible" : "hidden"}>
        <div className="lg:col-span-2 flex w-full">
          <OffenseCard
            key={resetCount}
            offenses={effectiveCharacter.offenses}
            baseOffenses={character.offenses}
            profileSources={profileSources}
            defaultOffenseId={effectiveCharacter.defaultOffenseId}
            weaponFocus={weaponFocus}
            staggered={staggered}
            followUpStrike={eventPerks.followUpStrike}
          />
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

function WarlordNote({ grade, suspended }: { grade: number; suspended: boolean })
{
  const attack = warlordBonuses(grade, "attack")!;
  const defense = warlordBonuses(grade, "defense")!;
  return (
    <div className="space-y-1 rounded-md border p-2 text-xs">
      <p><strong>Postawa Wojmistrza {grade}</strong> · obrażenia +{attack.damage}, redukcja +{attack.reduction}
        {grade > 1 && <> lub obrażenia +{defense.damage}, redukcja +{defense.reduction} (wybór przy wejściu)</>}.</p>
      <p>{suspended
        ? "Korzyści postawy są zawieszone. Stan jest rozliczany niezależnie."
        : "Korzyści trwają w tej postawie. Karta pokazuje zastosowane profile i sumy wpisane ręcznie."}</p>
    </div>
  );
}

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
