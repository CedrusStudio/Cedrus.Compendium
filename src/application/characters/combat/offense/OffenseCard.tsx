"use client";

import { DamageOffense, Offense, WeaponOffense, type WeaponSlot } from '@/domain/characters/combat/Offense';
import { Card, CardContent, CardHeader, CardTitle } from '@/ui/card';
import { displayedText } from '@/common/translations';
import { useCombatRolls } from '@/application/characters/combat/useCombatRolls';
import OffenseHeader from '@/application/characters/combat/offense/OffenseHeader';
import DamageBonusSubcard from '@/application/characters/combat/offense/DamageBonusSubcard';
import { WeaponDamageWithCriticalSubcard } from '@/application/characters/combat/offense/WeaponDamageWithCriticalSubcard';
import { useState } from 'react';
import { canFocusOffense } from '@/domain/characters/combat/warriorPerks';
import { followUpStrikeDamageGrade } from '@/domain/characters/combat/followUpStrike';
import { OffenseProfileBreakdown } from '@/application/common/combat/CombatProfileBreakdown';
import type { CombatProfileSource } from '@/application/common/combat/combatProfileSources';
import { Button } from '@/ui/button';
import { showHideIcon } from '@/common/icons';
import { offensePreset } from '@/domain/diceRoller';
import { useCombatRound } from '@/application/characters/combat/CombatRound';
import { dicePoolNames } from '@/application/dice-roller/DiceRollerPanel';

const attackRecordDescription = 'Zapis ataku zużywa akcję standardową w bieżącej rundzie. Rzut kośćmi oblicza obrażenia.';

type OffenseCardProps = 
{
  offenses: Offense[];
  baseOffenses?: Offense[];
  profileSources?: readonly CombatProfileSource[];
  defaultOffenseId?: string;
  weaponFocus?: number;
  followUpStrike?: number;
  melee?: boolean;
  staggered?: boolean;
};

export default function OffenseCard(props: OffenseCardProps)
{
  if (props.offenses.length === 0)
  {
    return null;
  }

  return <OffenseCardContent {...props} />;
}

function OffenseCardContent({ offenses, baseOffenses, profileSources = [], defaultOffenseId, weaponFocus = 0, followUpStrike, melee, staggered = false }: OffenseCardProps)
{
  const combat = useCombatRound();
  const [staggerWeapon, setStaggerWeapon] = useState<WeaponSlot>('leadingWeapon');
  const [focusOffenseId, setFocusOffenseId] = useState<string>();
  const [meleeSelected, setMeleeSelected] = useState(false);
  const followUpGrade = melee === false ? undefined : followUpStrikeDamageGrade(followUpStrike);
  const meleeAttack = melee ?? meleeSelected;
  const {
    effectiveOffense,
    followUpStrike: rolledFollowUpStrike,
    totalResult,
    damageParts,
    snapshotRoll,
    handleRoll, 
    handleWeaponReroll, 
    handleDamageOffenseReroll,
    leadingRolls,
    setLeadingRolls,
    secondaryRolls,
    setSecondaryRolls,
    damageBonusRolls,
    setDamageBonusRolls,
    additionalDamageBonusRolls,
    setAdditionalDamageBonusRolls,
    currentLeadingOffense,
    setCurrentLeadingOffense,
    currentSecondaryOffense,
    setCurrentSecondaryOffense,
    currentDamageBonus,
    setCurrentDamageBonus,
    currentAdditionalDamageBonus,
    setCurrentAdditionalDamageBonus,
    selectedOffenseIndex,
    setSelectedOffenseIndex
  } = useCombatRolls(
    offenses,
    defaultOffenseId,
    { offenseId: focusOffenseId, grade: weaponFocus },
    staggered ? { weapon: staggerWeapon } : undefined,
    meleeAttack ? followUpStrike : undefined,
    combat.inCombat ? `${combat.sessionId}:${combat.round}` : undefined,
  );

  const selectedOffense = offenses[selectedOffenseIndex];
  const baseOffense = baseOffenses?.[selectedOffenseIndex] ?? selectedOffense;
  const parts = damageParts();
  const canCompareFocus = canFocusOffense(offenses, selectedOffense.id);
  const focusApplied = canCompareFocus && focusOffenseId === selectedOffense.id;
  if (focusOffenseId && (!focusApplied || weaponFocus <= 0))
  {
    setFocusOffenseId(undefined);
  }
  const leadingOffense = selectedOffense.leadingWeapon;
  const secondaryOffense = selectedOffense.secondaryWeapon;
  const damageBonus = selectedOffense.damageBonus;
  const additionalDamageBonus = selectedOffense.additionalDamageBonus;
  const attack = { kind: 'attack', label: selectedOffense.name, offenseId: selectedOffense.id } as const;
  const [isDescriptionVisible, setIsDescriptionVisible] = useState<boolean>(true);

  const offenseDescription = selectedOffense.description?.trim();
  const hasDescription = Boolean(offenseDescription);
  const descriptionToggleLabel = isDescriptionVisible ? displayedText.hideDescription : displayedText.showDescription;

  const toggleDescriptionVisibility = () =>
  {
    setIsDescriptionVisible(previousValue => !previousValue);
  };

  const [previousOffense, setPreviousOffense] = useState(selectedOffense);
  if (previousOffense !== selectedOffense)
  {
    setPreviousOffense(selectedOffense);
    setIsDescriptionVisible(true);
    if (previousOffense.id !== selectedOffense.id) setMeleeSelected(false);
  }

  return (
    <Card className='w-full gap-3 bg-muted'>

      <CardHeader className='flex min-w-0 flex-col items-center gap-1 px-3 sm:px-6'>
        <div className='flex w-full flex-wrap items-center justify-center gap-x-1'>
          <CardTitle className='text-center text-2xl font-bold text-primary capitalize'>{displayedText.offense}</CardTitle>
          <div className='flex items-center'>
            <OffenseProfileBreakdown base={baseOffense} sources={profileSources} effective={effectiveOffense} presentation='popover'>
              {parts && (
                <p>Rzut (z premiami i krytykami): {parts.leading} broń wiodąca + {parts.secondary} broń dodatkowa
                  {' + '}{parts.bonus} obrażenia + {parts.additional} dodatkowe obrażenia + {parts.followUp} Cios za ciosem = {parts.total}</p>
              )}
              {combat.shared && combat.inCombat && <p className='text-muted-foreground'>{attackRecordDescription}</p>}
              {weaponFocus > 0 && (
                <div className='space-y-2 border-t pt-2'>
                  {canCompareFocus ? (
                    <>
                      <p className='text-muted-foreground'>Dla profilu bez wpisanego Skupienia na Broni. Zmiana czyści wynik rzutu.</p>
                      <Button
                        type='button'
                        size='sm'
                        variant={focusApplied ? 'secondary' : 'outline'}
                        className='h-auto min-h-9 whitespace-normal text-left'
                        aria-pressed={focusApplied}
                        onClick={() => setFocusOffenseId(focusApplied ? undefined : selectedOffense.id)}
                      >
                        Dolicz Skupienie na Broni (+{weaponFocus} na kość broni)
                      </Button>
                    </>
                  ) : (
                    <p className='text-muted-foreground'>Doliczanie Skupienia wymaga unikalnego identyfikatora profilu.</p>
                  )}
                </div>
              )}
            </OffenseProfileBreakdown>
            {hasDescription && (
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='size-11 text-muted-foreground'
                onClick={toggleDescriptionVisibility}
                aria-expanded={isDescriptionVisible}
                aria-label={descriptionToggleLabel}
                title={descriptionToggleLabel}
              >
                {showHideIcon(!isDescriptionVisible, 'h-4 w-4')}
              </Button>
            )}
          </div>
        </div>

        <OffenseHeader 
          offenses={offenses}
          selectedOffenseIndex={selectedOffenseIndex}
          className='w-full flex-wrap gap-2'
          setSelectedOffenseIndex={index =>
          {
            setFocusOffenseId(undefined);
            setMeleeSelected(false);
            setStaggerWeapon('leadingWeapon');
            setSelectedOffenseIndex(index);
          }}
          totalResult={totalResult}
          handleRoll={handleRoll}
          preset={offensePreset(effectiveOffense, dicePoolNames)}
          rollAction={combat.shared && combat.inCombat && (
            <Button
              type='button'
              variant='outline'
              className='min-h-11 px-3'
              disabled={!combat.canUse(attack)}
              onClick={() => combat.useAction({ ...attack, roll: parts ? snapshotRoll() : undefined })}
              title={attackRecordDescription}
            >
              Zapisz w rundzie
            </Button>
          )}
          disableInfo
        />
        {staggered && (
          <label className="flex flex-wrap items-center justify-center gap-2 text-center text-sm">
            Oszołomienie · bez krytyków · utracona kość broni
            <select
              className="rounded border bg-background px-2 py-1"
              value={currentLeadingOffense.amount > 0
                ? currentSecondaryOffense && currentSecondaryOffense.amount > 0 ? staggerWeapon : 'leadingWeapon'
                : 'secondaryWeapon'}
              disabled={currentLeadingOffense.amount <= 0 || !currentSecondaryOffense?.amount}
              onChange={event => setStaggerWeapon(event.target.value === 'secondaryWeapon' ? 'secondaryWeapon' : 'leadingWeapon')}
            >
              {currentLeadingOffense.amount > 0 && <option value="leadingWeapon">{displayedText.leading}</option>}
              {currentSecondaryOffense && currentSecondaryOffense.amount > 0 && <option value="secondaryWeapon">{displayedText.secondary}</option>}
              {currentLeadingOffense.amount <= 0 && !currentSecondaryOffense?.amount && <option value="secondaryWeapon">Brak</option>}
            </select>
          </label>
        )}
        {followUpGrade && (
          <div className="w-full space-y-1">
            {melee === undefined && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 shrink-0"
                  checked={meleeSelected}
                  onChange={event => setMeleeSelected(event.target.checked)}
                />
                Broń do walki wręcz
              </label>
            )}
            <p className="text-sm">
              Cios za ciosem · dodatkowa kość k{followUpGrade * 2} raz na cios za dublet, także między broniami
              {meleeAttack && '. Zmiana liczby lub rangi kości broni czyści wynik rzutu.'}
            </p>
            {rolledFollowUpStrike && <p className="text-sm">Dodatkowe obrażenia z dubletu +{rolledFollowUpStrike.roll}</p>}
          </div>
        )}
      </CardHeader>

      <CardContent className='flex min-w-0 flex-1 flex-col items-center justify-center gap-4 px-3 sm:px-6'>

        {
          hasDescription && isDescriptionVisible && (
            <p className='w-full max-w-md break-words text-center text-sm italic text-muted-foreground'>
              {offenseDescription}
            </p>
          )
        }

        <div className='flex w-full flex-col flex-wrap gap-1 place-content-center md:flex-row'>

        <WeaponDamageWithCriticalSubcard 
          name={displayedText.leading}
          weaponOffense={currentLeadingOffense}
          baseWeaponOffense={leadingOffense}
          rolls={leadingRolls}
          setRolls={setLeadingRolls}
          setOffense={setCurrentLeadingOffense}
          handleWeaponReroll={(index, weapon, setRolls) => handleWeaponReroll(index, weapon, setRolls, 'leadingWeapon')}
          resetCallback={() => setCurrentLeadingOffense(leadingOffense)}
        />
            
        {
          currentSecondaryOffense && (
            <WeaponDamageWithCriticalSubcard 
              name={displayedText.secondary}
              weaponOffense={currentSecondaryOffense}
              baseWeaponOffense={secondaryOffense as WeaponOffense}
              rolls={secondaryRolls}
              setRolls={setSecondaryRolls}
              setOffense={weaponOffense => setCurrentSecondaryOffense(weaponOffense as WeaponOffense)}
              handleWeaponReroll={(index, weapon, setRolls) => handleWeaponReroll(index, weapon, setRolls, 'secondaryWeapon')}
              resetCallback={() => setCurrentSecondaryOffense(secondaryOffense)}
            />
          ) 
        }

        <DamageBonusSubcard
          damageBonus={damageBonus}
          currentDamageBonus={currentDamageBonus}
          damageBonusRolls={damageBonusRolls}
          handleDamageOffenseReroll={handleDamageOffenseReroll}
          setCurrentDamageBonus={setCurrentDamageBonus}
          setDamageBonusRolls={setDamageBonusRolls}
        />
            
        {
          currentAdditionalDamageBonus && (
            <DamageBonusSubcard
              damageBonus={additionalDamageBonus as DamageOffense}
              currentDamageBonus={currentAdditionalDamageBonus}
              damageBonusRolls={additionalDamageBonusRolls}
              handleDamageOffenseReroll={handleDamageOffenseReroll}
              setCurrentDamageBonus={additionalDamageOffense => setCurrentAdditionalDamageBonus(additionalDamageOffense as DamageOffense)}
              setDamageBonusRolls={setAdditionalDamageBonusRolls}
            />
          ) 
        }

        </div>
        
      </CardContent>
    </Card>
  );
}
