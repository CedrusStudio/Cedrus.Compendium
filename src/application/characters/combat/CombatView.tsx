"use client";

import { excludedStanceIds, savedCombatModes, stanceActionFilter } from "@/domain/characters/combat/sheetModeRules";
import { readEventPerks } from "@/domain/characters/combat/complexRules";
import { Character } from "@/domain/characters/Character";
import OffenseCard from "@/application/characters/combat/offense/OffenseCard";
import ModesCard from "@/application/characters/combat/ModesCard";
import ManeuversCard from "@/application/characters/combat/ManeuversCard";
import PowerCard from "@/application/characters/combat/power/PowerCard";
import { Activity, useEffect, useMemo, useState, type ReactNode } from "react";
import CombatVitals from "@/application/characters/combat/CombatVitals";
import { CombatRoundControls, CombatRoundProvider, useCombatRound } from "@/application/characters/combat/CombatRound";
import { applyActiveBuffProfile } from "@/domain/characters/buffs/applyBuffProfile";
import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import { applyCombatVitals, combatVitalBases, createCombatVitals, rebaseCombatVitals, type CombatVitalState, type VitalTotals } from "./combatVitalState";
import { reviewedWarlord, warlordBonuses } from "@/domain/characters/combat/warlord";
import CombatPassives from "./CombatPassives";
import { combatProfileSources, type CombatProfileSource } from "@/application/common/combat/combatProfileSources";
import { createBuffsPayload, useProfileMutation } from "../buffs/useProfileMutation";
import type { BuffsDto } from "@/persistence/schemas/characters/buffs/buffsSchema";

type ActiveModifierProfileIdsFieldName = 'activeBuffProfileIds' | 'activeStanceModifierProfileIds' | 'activeStateModifierProfileIds' | 'activeOtherModifierProfileIds';

export type CombatModes = { stanceId?: string; stateId?: string; stanceSuspended: boolean };

type CombatViewProps =
{
  character: Character;
  weaponFocus?: number;
  selectedStanceId?: string;
  selectedStateId?: string;
  onSelectedStanceIdChange?: (modeId: string | undefined) => void;
  onSelectedStateIdChange?: (modeId: string | undefined) => void;
  onCombatModesChange?: (modes: CombatModes) => void;
};

export default function CombatView(props: CombatViewProps)
{
  return <CombatViewSession key={props.character.id} {...props} />;
}

function selectProfiles(character: Character, selectedStanceId: string | undefined, selectedStateId: string | undefined, suspended: boolean)
{
  const activeStanceModifierProfileIds = suspended
    ? []
    : character.activeStanceModifierProfileIds.filter(id =>
      character.stanceModifierProfiles.some(profile =>
        profile.id === id && (!profile.linkedEntityId || profile.linkedEntityId === selectedStanceId)));
  const activeStateModifierProfileIds = character.activeStateModifierProfileIds.filter(id =>
    character.stateModifierProfiles.some(profile =>
      profile.id === id && (!profile.linkedEntityId || profile.linkedEntityId === selectedStateId)));
  return { ...character, activeStanceModifierProfileIds, activeStateModifierProfileIds };
}

function useSelectedProfiles(character: Character, stanceId: string | undefined, stateId: string | undefined, suspended: boolean)
{
  return useMemo(() =>
  {
    const selected = selectProfiles(character, stanceId, stateId, suspended);
    return { effectiveCharacter: applyActiveBuffProfile(selected), profileSources: combatProfileSources(selected) };
  }, [character, stanceId, stateId, suspended]);
}

function CombatViewSession(props: CombatViewProps)
{
  const { character, onCombatModesChange } = props;
  const [stanceSelection, setStanceSelection] = useState<{ id?: string }>();
  const [stateSelection, setStateSelection] = useState<{ id?: string }>();
  const savedModes = savedCombatModes(character);
  const requestedStanceId = stanceSelection ? stanceSelection.id : props.selectedStanceId ?? savedModes.stanceId;
  const requestedStateId = stateSelection ? stateSelection.id : props.selectedStateId ?? savedModes.stateId;
  const selectedStateId = character.states.find(state => state.id === requestedStateId)?.id;

  const excluded = excludedStanceIds(character, selectedStateId);
  const selectedStanceId = character.stances.find(stance => stance.id === requestedStanceId && !excluded.includes(stance.id))?.id;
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
  const stanceSuspended = staggered || stunned;
  const { effectiveCharacter, profileSources } = useSelectedProfiles(character, selectedStanceId, selectedStateId, stanceSuspended);
  const bases = combatVitalBases(effectiveCharacter);
  const [vitals, setVitals] = useState(() => createCombatVitals(bases));
  const [startSnapshot, setStartSnapshot] = useState<{
    vitals: CombatVitalState; stanceId?: string; stateId?: string; staggered: boolean; stunned: boolean;
  }>();
  const { balance: hp } = vitals.hp;
  const { turnsAtOrBelowZero } = vitals;
  // Effective stat changes move the current balances by the same amount.
  if (vitals.hp.base !== bases.hp || vitals.barrier.base !== bases.barrier)
    setVitals(rebaseCombatVitals(vitals, bases));

  useEffect(() =>
  {
    onCombatModesChange?.({ stanceId: selectedStanceId, stateId: selectedStateId, stanceSuspended });
  }, [onCombatModesChange, selectedStanceId, selectedStateId, stanceSuspended]);

  const canFight = canKeepFighting(effectiveCharacter.health, hp, turnsAtOrBelowZero);
  const actionRestriction = stunned || !canFight ? "all" : staggered ? "maneuvers" : undefined;

  function changeVitals(next: VitalTotals, reset?: keyof VitalTotals)
  {
    setVitals(applyCombatVitals(vitals, next, reset));
    return () => setVitals(current => rebaseCombatVitals(vitals, { hp: current.hp.base, barrier: current.barrier.base }));
  }

  function clearTurnConditions()
  {
    setStaggered(false);
    setStunned(false);
  }

  function endTurn()
  {
    setVitals(current => current.hp.balance > 0 ? current : { ...current, turnsAtOrBelowZero: current.turnsAtOrBelowZero + 1 });
    clearTurnConditions();
  }

  function restoreVitals(snapshot: CombatVitalState, stanceId?: string, stateId?: string, suspended = false)
  {
    const restored = applyActiveBuffProfile(selectProfiles(character, stanceId, stateId, suspended));
    setVitals(rebaseCombatVitals({ ...snapshot, turnsAtOrBelowZero: 0 }, combatVitalBases(restored), true));
  }

  function startCombat()
  {
    setStartSnapshot({ vitals, stanceId: selectedStanceId, stateId: selectedStateId, staggered, stunned });
    setVitals(current => ({ ...current, turnsAtOrBelowZero: 0 }));
  }

  function finishCombat()
  {
    clearTurnConditions();
    restoreVitals(vitals, selectedStanceId, selectedStateId);
    setStartSnapshot(undefined);
  }

  function resetCombat()
  {
    if (!startSnapshot) return;

    const stateId = character.states.find(mode => mode.id === startSnapshot.stateId)?.id;
    const unavailable = excludedStanceIds(character, stateId);
    const stanceId = character.stances.find(mode => mode.id === startSnapshot.stanceId && !unavailable.includes(mode.id))?.id;
    setStanceSelection({ id: stanceId });
    setStateSelection({ id: stateId });
    props.onSelectedStanceIdChange?.(stanceId);
    props.onSelectedStateIdChange?.(stateId);
    setStaggered(startSnapshot.staggered);
    setStunned(startSnapshot.stunned);
    restoreVitals(startSnapshot.vitals, stanceId, stateId, startSnapshot.staggered || startSnapshot.stunned);
  }

  const allowAction = !stanceSuspended ? stanceActionFilter(character, selectedStanceId) : undefined;
  return (
    <CombatRoundProvider powers={character.powers} actionRestriction={actionRestriction} allowAction={allowAction} onEndTurn={endTurn} onStart={startCombat} onFinish={finishCombat} onReset={resetCombat}>
      <CombatViewContent
        {...props}
        effectiveCharacter={effectiveCharacter}
        profileSources={profileSources}
        excludedStances={excluded}
        stanceSuspended={stanceSuspended}
        selectedStanceId={selectedStanceId}
        onSelectedStanceIdChange={setStance}
        selectedStateId={selectedStateId}
        onSelectedStateIdChange={setState}
        staggered={staggered}
        roundConditions={
          <div role="group" aria-label="Stan w walce" className="flex flex-wrap items-center justify-center gap-1.5 @min-[32rem]:justify-start">
            <RoundCondition label="Oszołomienie" active={staggered} onChange={setStaggered} />
            <RoundCondition label="Ogłuszenie" active={stunned} onChange={setStunned} />
          </div>
        }
        disabledActions={stunned || !canFight}
        vitals={vitals}
        onVitalsChange={changeVitals}
        notices={
          <>
            {excluded.length > 0 && (
              <p className="text-xs">Aktywny stan wyklucza postawy: {character.stances.filter(s => excluded.includes(s.id)).map(s => s.name).join(", ")}. Po zmianie stanu wybierz postawę ponownie.</p>
            )}
            {allowAction && <p className="text-xs">Postawa wyklucza atak oraz ofensywne manewry i zaklęcia. Przy braku oznaczenia sprawdź opis. Możesz reagować obronnie.</p>}
            {hp <= 0 && (
              <p role="status" className="text-sm font-medium">
                {canFight ? `Pozostałe tury walki: ${Math.max(0, effectiveCharacter.health.lethalRounds - turnsAtOrBelowZero)}` : "Postać nie może walczyć"}
              </p>
            )}
          </>
        }
      />
    </CombatRoundProvider>
  );
}

function RoundCondition({ label, active, onChange }: { label: string; active: boolean; onChange: (value: boolean) => void })
{
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs font-medium hover:bg-accent has-checked:border-amber-500/60 has-checked:bg-amber-500/15 has-focus-visible:ring-2 has-focus-visible:ring-ring">
      <input type="checkbox" className="size-4 accent-amber-500" checked={active} onChange={event => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

type CombatViewContentProps = CombatViewProps & {
  roundConditions: ReactNode;
  notices: ReactNode;
  effectiveCharacter: Character;
  profileSources: CombatProfileSource[];
  excludedStances: string[];
  stanceSuspended: boolean;
  staggered: boolean;
  disabledActions: boolean;
  vitals: CombatVitalState;
  onVitalsChange: (vitals: VitalTotals, reset?: keyof VitalTotals) => () => void;
};

function CombatViewContent({
  character, effectiveCharacter, profileSources, stanceSuspended, excludedStances, weaponFocus, selectedStanceId, selectedStateId,
  onSelectedStanceIdChange, onSelectedStateIdChange, staggered, disabledActions, vitals, onVitalsChange, roundConditions, notices,
}: CombatViewContentProps)
{
  const { resetCount, hasActed, turnEnded } = useCombatRound();
  const modesLocked = disabledActions || hasActed || turnEnded;
  const hasStances = character.stances.length > 0;
  const hasStates = character.states.length > 0;
  const hasSplitModesLayout = hasStances && hasStates;

  const { handleSubmit, isPending } = useProfileMutation(character.id);

  const linkedStanceProfiles = createLinkedModeProfiles
  (
    character,
    character.stanceModifierProfiles,
    'activeStanceModifierProfileIds',
    selectedStanceId,
    handleSubmit,
  );

  const linkedStateProfiles = createLinkedModeProfiles
  (
    character,
    character.stateModifierProfiles,
    'activeStateModifierProfileIds',
    selectedStateId,
    handleSubmit,
  );

  // Mode ids that have at least one linked wzmocnienie — surfaced in the picker.
  const stanceLinkedModeIds = collectLinkedModeIds(character.stanceModifierProfiles);
  const stateLinkedModeIds = collectLinkedModeIds(character.stateModifierProfiles);
  const eventPerks = readEventPerks(character.perks).ranks;
  const stance = character.stances.find(mode => mode.id === selectedStanceId);

  return (
    <div className='flex flex-col gap-3'>

      <CombatRoundControls passives={<CombatPassives perks={character.perks} ranks={eventPerks} />}>
        {roundConditions}
      </CombatRoundControls>

      {notices}

      <CombatVitals
        character={effectiveCharacter}
        baseDefenses={character.defenses}
        profileSources={profileSources}
        staggered={staggered}
        disabledGuards={disabledActions}
        vitals={vitals}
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
                  profilesPending={isPending}
                  effectsSuspended={stanceSuspended}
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
                  profilesPending={isPending}
                  linkedModeIds={stateLinkedModeIds}
                />
              )
            }
          </div>
        )
      }

      {stance && reviewedWarlord(stance) && <WarlordNote grade={stance.grade} suspended={stanceSuspended} />}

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
      isActive: character[activeIdsFieldName].includes(profile.id),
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
