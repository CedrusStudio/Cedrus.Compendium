"use client";

import type { Defense } from '@/domain/characters/combat/Defense';
import ReductionSelect from './ReductionSelect';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/ui/card';

import { Minus, Plus, RotateCcw, ShieldOff } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { displayedText } from '@/common/translations';
import SelectOneOf from '@/common/components/selects/SelectOneOf';
import IncomingHitSheet, { type IncomingHitResult } from '@/application/characters/combat/IncomingHitSheet';
import { DefenseProfileBreakdown } from '@/application/common/combat/CombatProfileBreakdown';
import type { CombatProfileSource } from '@/application/common/combat/combatProfileSources';
import { immunityIcon, reductionIcons, resistanceIcon, showHideIcon } from '@/common/icons';
import { Button } from '@/ui/button';
import { Input } from '@/ui/input';
import type { DamageType } from '@/domain/combat-lab/effects/Effect';
import {
  applyCriticalDamageReduction, bypassesBarrier, bypassesDefense, createRoundDefense,
  disableGuards, halveGuards, reductionModeFor,
  remainingDefense, RESISTANCE_SOURCE_LIMIT, resolveDamageReduction, type RoundDefense,
} from '@/domain/characters/combat/DefenseResolution';

type DefenseCardProps = 
{
  defenses: Defense[];
  baseDefenses?: Defense[];
  profileSources?: readonly CombatProfileSource[];
  defaultDefenseId?: string;
  round?: number;
  sessionKey?: string;
  staggered?: boolean;
  disabledGuards?: boolean;
  onApplyDamage?: (result: IncomingHitResult, bypassBarrier: boolean, undo: () => void) => void;
};

export default function DefenseCard({ defenses, baseDefenses, profileSources = [], defaultDefenseId, round, sessionKey, staggered, disabledGuards, onApplyDamage }: DefenseCardProps)
{
  const [reductionAdjustment, setReductionAdjustment] = useState<number>(0);
  const [damageType, setDamageType] = useState<DamageType>("zwyczajne");
  const [ledger, setLedger] = useState<{ round?: number; sessionKey?: string; spent: RoundDefense; result?: IncomingHitResult }>(
    () => ({ round, sessionKey, spent: createRoundDefense() }),
  );
  const currentLedger = ledger.round === round && ledger.sessionKey === sessionKey ? ledger : undefined;
  const spent = currentLedger?.spent ?? createRoundDefense();

  const getInitialDefenseIndex = () => {
    if (!defaultDefenseId) return 0;
    const index = defenses.findIndex(d => d.id === defaultDefenseId);
    return index >= 0 ? index : 0;
  };

  const [selectedDefenseIndex, setSelectedDefenseIndex] = useState<number>(getInitialDefenseIndex());
  const safeSelectedDefenseIndex = defenses.length === 0 ? 0 : Math.min(selectedDefenseIndex, defenses.length - 1);
  const selectedDefense = defenses[safeSelectedDefenseIndex];
  const baseDefense = baseDefenses?.[safeSelectedDefenseIndex] ?? selectedDefense;
  const [immunity, setImmunity] = useState<number>(selectedDefense?.immunity ?? 0);
  const [resistance, setResistance] = useState<number>(selectedDefense?.resistance ?? 0);
  const [isDescriptionVisible, setIsDescriptionVisible] = useState<boolean>(true);

  const defenseDescription = selectedDefense?.description?.trim();
  const hasDescription = Boolean(defenseDescription);
  const descriptionToggleLabel = isDescriptionVisible ? displayedText.hideDescription : displayedText.showDescription;

  const profile = selectedDefense && { ...selectedDefense, resistance, bonus: selectedDefense.bonus + reductionAdjustment };
  const defense = profile && (disabledGuards ? disableGuards(profile) : staggered ? halveGuards(profile) : profile);
  const reductionMode = reductionModeFor(damageType);
  const ignoresDefense = bypassesDefense(damageType);
  const remaining = defense && remainingDefense(defense, spent);
  const availableResistance = spent.sources < RESISTANCE_SOURCE_LIMIT ? resistance : 0;
  const resetReduction = () => setReductionAdjustment(0);

  function applyDamage(amount: number, bonus: number, critReduction: number)
  {
    const updated = { ...spent };
    const damage = applyCriticalDamageReduction(amount, bonus, critReduction);
    const result = resolveDamageReduction(damage, defense, damageType, updated);
    const hit = { ...result, raw: amount, critical: amount - damage, parry: updated.parry - spent.parry };
    setLedger({ round, sessionKey, spent: updated, result: hit });
    onApplyDamage?.(hit, bypassesBarrier(damageType), () => setLedger(ledger));
  }

  function resetDefense()
  {
    setLedger({ round, sessionKey, spent: createRoundDefense() });
  }

  const toggleDescriptionVisibility = () =>
  {
    setIsDescriptionVisible(previousValue => !previousValue);
  };

  if (defenses.length > 0 && selectedDefenseIndex > defenses.length - 1)
  {
    setSelectedDefenseIndex(0);
  }

  const [previousDefense, setPreviousDefense] = useState(selectedDefense);
  if (previousDefense !== selectedDefense)
  {
    setPreviousDefense(selectedDefense);
    if (selectedDefense)
    {
      setImmunity(selectedDefense.immunity);
      setResistance(selectedDefense.resistance);
      setIsDescriptionVisible(true);
    }
  }

  if (!selectedDefense && !onApplyDamage)
  {
    return null;
  }
  
  return (
    <Card className='h-full w-full gap-3 bg-muted'>
      <CardHeader className='flex flex-col items-center gap-1 px-3 xl:px-6'>
        <div className='flex w-full flex-wrap items-center justify-center gap-x-1'>
          <CardTitle className='text-center text-2xl font-bold text-primary capitalize'>{displayedText.defense}</CardTitle>
          <div className='flex items-center'>
            {selectedDefense && baseDefense && remaining && (
              <DefenseProfileBreakdown
                base={baseDefense}
                sources={profileSources}
                effective={{ ...remaining, resistance: Math.max(0, availableResistance) }}
                type={reductionMode}
                presentation='popover'
                bypassed={ignoresDefense}
              >
                {resistance !== selectedDefense.resistance && <p>Ręczna korekta odporności: {selectedDefense.resistance} → {resistance}.</p>}
                {reductionAdjustment !== 0 && <p>Ręczna korekta redukcji: {reductionAdjustment > 0 && '+'}{reductionAdjustment}.</p>}
                {(disabledGuards || staggered) && <p>{disabledGuards ? 'Blok, parowanie i unik są wyłączone.' : 'Oszołomienie zmniejsza blok, parowanie i unik o połowę.'}</p>}
              </DefenseProfileBreakdown>
            )}
            <IncomingHitSheet
              damageType={damageType}
              onDamageTypeChange={setDamageType}
              onApplyDamage={applyDamage}
              result={currentLedger?.result}
              onResetDefense={round === undefined ? resetDefense : undefined}
            >
              {selectedDefense && (
                <div className='flex items-end gap-2'>
                  <label className='grid min-w-0 flex-1 gap-1.5 text-sm font-medium'>
                    Premia ogólna do redukcji
                    <Input className='min-h-11 border bg-background' type='number' step='any' value={reductionAdjustment} onChange={event => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) setReductionAdjustment(value);
                    }} />
                  </label>
                  <Button type='button' variant='outline' size='icon' className='size-11' aria-label='Wyzeruj premię do redukcji' title='Wyzeruj premię do redukcji' onClick={resetReduction}>
                    <RotateCcw className='size-4' aria-hidden='true' />
                  </Button>
                </div>
              )}
            </IncomingHitSheet>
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

        {
          defenses.length > 1 && (
            <div className='max-w-full'>
              <SelectOneOf
                name='defense'
                defaultValue='0'
                index={safeSelectedDefenseIndex}
                items={defenses}
                setIndex={setSelectedDefenseIndex}
                disableInfo
              />
            </div>
          )
        }
      </CardHeader>

      <CardContent className='flex flex-1 flex-col items-center justify-center gap-3 px-3 xl:px-6'>
        {hasDescription && isDescriptionVisible && (
          <p className='max-w-md break-words text-center text-sm italic text-muted-foreground'>{defenseDescription}</p>
        )}
        {selectedDefense && remaining ? (
          <dl className='grid w-full max-w-80 gap-1.5'>
            <DefenseStat name={displayedText.immunity} icon={immunityIcon('size-5')} value={immunity}
              onAdjust={amount => setImmunity(previous => previous + amount)} onReset={() => setImmunity(selectedDefense.immunity)} />
            <DefenseStat name={displayedText.resistance} icon={resistanceIcon('size-5')} value={availableResistance}
              onAdjust={amount => setResistance(previous => previous + amount)} onReset={() => setResistance(selectedDefense.resistance)} />
            <DefenseStat name='Redukcja' actionTarget='redukcję' icon={ignoresDefense ? <ShieldOff className='size-5' /> : reductionIcons[reductionMode]}
              value={<ReductionSelect remaining={remaining} damageType={damageType} onChange={setDamageType} />}
              onAdjust={amount => setReductionAdjustment(previous => previous + amount)} onReset={resetReduction}
              disabled={ignoresDefense} />
          </dl>
        ) : <p className='text-center text-sm text-muted-foreground'>Brak profilu obrony</p>}
      </CardContent>
    </Card>
  );
};

type DefenseStatProps = {
  name: string;
  actionTarget?: string;
  icon: ReactNode;
  value: ReactNode;
  onAdjust: (amount: number) => void;
  onReset: () => void;
  disabled?: boolean;
};

function DefenseStat({ name, actionTarget = name, icon, value, onAdjust, onReset, disabled }: DefenseStatProps)
{
  return (
    <div className='grid min-h-11 grid-cols-[2.25rem_minmax(0,1fr)_4.5rem] pointer-coarse:grid-cols-[2.75rem_minmax(0,1fr)_5.5rem] items-center gap-2 pointer-coarse:gap-1 rounded-lg border bg-background/50 px-1.5'>
      <dt className='flex items-center justify-center text-primary'>
        <span className='sr-only'>{name}</span>
        <Button type='button' variant='ghost' size='icon' className='pointer-coarse:size-11' aria-label={`Przywróć ${actionTarget} z profilu`} title={`Przywróć ${actionTarget} z profilu`} onClick={onReset} disabled={disabled}>
          <span aria-hidden='true'>{icon}</span>
        </Button>
      </dt>
      <dd className='break-all text-center text-lg font-semibold tabular-nums'>{value}</dd>
      <dd className='flex'>
        <Button type='button' variant='ghost' size='icon' aria-label={`Zmniejsz ${actionTarget}`} title={`Zmniejsz ${actionTarget}`} onClick={() => onAdjust(-1)} disabled={disabled}>
          <Minus className='size-3.5' aria-hidden='true' />
        </Button>
        <Button type='button' variant='ghost' size='icon' aria-label={`Zwiększ ${actionTarget}`} title={`Zwiększ ${actionTarget}`} onClick={() => onAdjust(1)} disabled={disabled}>
          <Plus className='size-3.5' aria-hidden='true' />
        </Button>
      </dd>
    </div>
  );
}
