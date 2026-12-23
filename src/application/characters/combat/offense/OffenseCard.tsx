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
import { WeaponFocusBreakdown } from '@/application/common/combat/WeaponFocusBreakdown';
import { OffenseProfileBreakdown } from '@/application/common/combat/CombatProfileBreakdown';
import type { CombatProfileSource } from '@/application/common/combat/combatProfileSources';
import { Button } from '@/ui/button';
import { showHideIcon } from '@/common/icons';
import { offensePreset } from '@/domain/diceRoller';
import { useCombatRound } from '@/application/characters/combat/CombatRound';
import { dicePoolNames } from '@/application/dice-roller/DiceRollerPanel';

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
    followUpStrikePending,
    totalResult,
    damageParts,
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
    <Card className='bg-muted w-full'>

      <CardHeader className='flex flex-col gap-3 items-center justify-center'>
        <div className='relative flex w-full items-center justify-center'>
          <CardTitle className='font-bold'>
            <span className='capitalize text-2xl'>{displayedText.offense}</span>
          </CardTitle>

          {
            hasDescription && (
              <Button
                type='button'
                variant='ghost'
                className='absolute right-0 h-8 w-8 p-0 text-muted-foreground'
                onClick={toggleDescriptionVisibility}
                aria-expanded={isDescriptionVisible}
                aria-label={descriptionToggleLabel}
                title={descriptionToggleLabel}
              >
                {showHideIcon(!isDescriptionVisible, 'h-4 w-4')}
              </Button>
            )
          }
        </div>

        <OffenseHeader 
          offenses={offenses}
          selectedOffenseIndex={selectedOffenseIndex}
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
          disableInfo
        />
        <OffenseProfileBreakdown base={baseOffense} sources={profileSources} effective={effectiveOffense}>
          {parts && (
            <p>Rzut (z premiami i krytykami): {parts.leading} broń wiodąca + {parts.secondary} broń dodatkowa
              {' + '}{parts.bonus} obrażenia + {parts.additional} dodatkowe obrażenia + {parts.followUp} Cios za ciosem = {parts.total}</p>
          )}
        </OffenseProfileBreakdown>
        {staggered && (
          <label className="flex items-center gap-2 text-sm">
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
        {combat.shared && (
          <Button
            type="button"
            variant="outline"
            disabled={!combat.canUse({ kind: "attack" })}
            onClick={() => combat.useAction({ kind: "attack", label: selectedOffense.name })}
          >
            Zapisz atak
          </Button>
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
            <p className="text-sm">Cios za ciosem · dodatkowa kość k{followUpGrade * 2} przy dublecie w rzucie na karcie</p>
            {rolledFollowUpStrike && <p className="text-sm">Dodatkowe obrażenia z dubletu +{rolledFollowUpStrike.roll}</p>}
            {followUpStrikePending && <p className="text-sm">Cios za ciosem · układ kości wymaga ręcznego rozliczenia</p>}
          </div>
        )}
        {weaponFocus > 0 && (
          <div className="w-full space-y-2">
            {canCompareFocus ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 shrink-0"
                  checked={focusApplied}
                  onChange={event => setFocusOffenseId(event.target.checked ? selectedOffense.id : undefined)}
                />
                Dolicz Skupienie na Broni (+{weaponFocus} obrażeń na kość broni)
              </label>
            ) : (
              <p className="text-xs text-muted-foreground">
                Kilka profili ma ten sam identyfikator. Doliczanie premii jest niedostępne.
              </p>
            )}
            {canCompareFocus && (
              <p className="text-xs text-muted-foreground">
                Dolicz premię tylko wtedy, gdy profil jej nie zawiera. Zmiana czyści wynik rzutu.
              </p>
            )}
            <WeaponFocusBreakdown
              leading={effectiveOffense.leadingWeapon}
              secondary={effectiveOffense.secondaryWeapon}
              grade={weaponFocus}
              applied={focusApplied}
            />
          </div>
        )}
      </CardHeader>

      <CardContent className='flex flex-col flex-1 gap-5 place-items-center place-content-center'>

        {
          hasDescription && isDescriptionVisible && (
            <p className='w-full max-w-md text-center text-sm italic text-muted-foreground'>
              {offenseDescription}
            </p>
          )
        }

        <div className='flex w-full flex-col flex-wrap gap-1 place-content-center md:flex-row'>

        <WeaponDamageWithCriticalSubcard 
          name={displayedText.leading}
          showBonusBeforeFocus={focusApplied}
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
              showBonusBeforeFocus={focusApplied}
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
