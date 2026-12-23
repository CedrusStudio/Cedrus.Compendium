"use client";

import { calculateSelectedReduction, Defense } from '@/domain/characters/combat/Defense';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/ui/card';

import { useState } from 'react';
import { Field } from "@/common/components/fields";
import ChangeButtons from '@/common/components/buttons/ChangeButtons';
import { Label } from '@/ui/label';
import { displayedText } from '@/common/translations';
import SelectOneOf from '@/common/components/selects/SelectOneOf';
import DefenseReductionInfoContent from '@/application/characters/combat/DefenseReductionInfoContent';
import { DefenseProfileBreakdown } from '@/application/common/combat/CombatProfileBreakdown';
import type { CombatProfileSource } from '@/application/common/combat/combatProfileSources';
import FieldWithTooltip from '@/common/components/fields/FieldWithTooltip';
import { gainIcon, immunityIcon, resistanceIcon, showHideIcon } from '@/common/icons';
import { DispatchSetInput, setIf } from '@/common/global/resolveSetState';
import VerticalChangeButtons from '@/common/components/buttons/VerticalChangeButtons';
import ResetButton from '@/common/components/buttons/ResetButton';
import { Button } from '@/ui/button';
import type { DamageType } from '@/domain/combat-lab/effects/Effect';
import {
  applyCriticalDamageReduction, bypassesBarrier, bypassesDefense, createRoundDefense,
  disableGuards, halveGuards, reductionModeFor,
  remainingDefense, RESISTANCE_SOURCE_LIMIT, resolveDamageReduction,
} from '@/domain/characters/combat/DefenseResolution';

const damageTypes = ["zwyczajne", "blokowane", "bezpośrednie", "nieuchronne", "śmiertelne"] as const satisfies readonly DamageType[];

type DefenseCardProps = 
{
  defenses: Defense[];
  baseDefenses?: Defense[];
  profileSources?: readonly CombatProfileSource[];
  defaultDefenseId?: string;
  round?: number;
  staggered?: boolean;
  disabledGuards?: boolean;
  onApplyDamage?: (amount: number, bypassBarrier: boolean) => void;
};

export default function DefenseCard({ defenses, baseDefenses, profileSources = [], defaultDefenseId, round, staggered, disabledGuards, onApplyDamage }: DefenseCardProps)
{
  const [reductionIncreaseChangeAmount, setReductionIncreaseChangeAmount] = useState<number>(1);
  const [rawDamage, setRawDamage] = useState("1");
  const [criticalBonus, setCriticalBonus] = useState("0");
  const [criticalReduction, setCriticalReduction] = useState("0");
  const [reductionIncrease, setReductionIncrease] = useState<number>(0);
  const [damageType, setDamageType] = useState<DamageType>("zwyczajne");
  const [ledger, setLedger] = useState(() => ({ round, spent: createRoundDefense() }));
  const spent = ledger.round === round ? ledger.spent : createRoundDefense();
  const amount = Number(rawDamage);
  const bonus = Number(criticalBonus);
  const critReduction = Number(criticalReduction);
  const canApplyDamage = Number.isSafeInteger(amount) && amount > 0
    && Number.isSafeInteger(bonus) && bonus >= 0 && bonus <= amount
    && Number.isSafeInteger(critReduction) && critReduction >= 0;
  const [lastDamage, setLastDamage] = useState<{
    round: number | undefined;
    raw: number;
    critical: number;
    resistance: number;
    reduction: number;
    parry: number;
    dealt: number;
  }>();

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

  function setReductionIncreaseIfPositive(setInput: DispatchSetInput<number>) 
  {
    setIf(newValue => newValue >= 0, (value) => setReductionIncrease(value), setInput, reductionIncrease);
  }

  const profile = selectedDefense && { ...selectedDefense, resistance, bonus: selectedDefense.bonus + reductionIncrease };
  const defense = profile && (disabledGuards ? disableGuards(profile) : staggered ? halveGuards(profile) : profile);
  const reductionMode = reductionModeFor(damageType);
  const remaining = defense && remainingDefense(defense, spent);
  const availableReduction = remaining && !bypassesDefense(damageType)
    ? Math.max(0, calculateSelectedReduction(remaining, reductionMode))
    : 0;

  function applyDamage()
  {
    if (!canApplyDamage) return;
    const updated = { ...spent };
    const damage = applyCriticalDamageReduction(amount, bonus, critReduction);
    const result = resolveDamageReduction(damage, defense, damageType, updated);
    setLedger({ round, spent: updated });
    setLastDamage({ ...result, round, raw: amount, critical: amount - damage, parry: updated.parry - spent.parry });
    setCriticalBonus("0");
    onApplyDamage?.(result.dealt, bypassesBarrier(damageType));
  }

  function resetDefense()
  {
    setLedger({ round, spent: createRoundDefense() });
    setLastDamage(undefined);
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
    <Card className='bg-muted flex flex-col h-full w-full'>

      <CardHeader className='flex flex-col gap-3 items-center justify-center'>
        <div className='relative flex w-full items-center justify-center'>
          <CardTitle className='font-bold text-2xl capitalize text-center text-primary'>{displayedText.defense}</CardTitle>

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

        {
          defenses.length > 1 && (
            <SelectOneOf
              name='defense'
              defaultValue='0'
              index={safeSelectedDefenseIndex}
              items={defenses}
              setIndex={setSelectedDefenseIndex}
              disableInfo
            />
          )
        }
      </CardHeader>

      <CardContent className='flex flex-col flex-1 gap-5 place-items-center place-content-center'>

        {
          hasDescription && isDescriptionVisible && (
            <p className='max-w-md text-center text-sm italic text-muted-foreground'>
              {defenseDescription}
            </p>
          )
        }

        {selectedDefense && remaining && (
          <div className='flex flex-col place-content-center place-items-center gap-y-4'>
          <Field value={immunity}>
            <Field.Label className='flex items-center gap-1'>
              <FieldWithTooltip name={displayedText.immunity}>
                <ResetButton asChild variant='ghost' className='h-6 w-6' defaultValuesWithSetters={[[selectedDefense.immunity, setImmunity]]}>
                  {immunityIcon()}
                </ResetButton>
              </FieldWithTooltip>
              <VerticalChangeButtons setValue={setImmunity} />
            </Field.Label>
            <Field.Value />
          </Field>

          <Field value={spent.sources < RESISTANCE_SOURCE_LIMIT ? resistance : 0}>
            <Field.Label className='flex items-center gap-1'>
              <FieldWithTooltip name={displayedText.resistance}>
                <ResetButton asChild variant='ghost' className='h-6 w-6' defaultValuesWithSetters={[[selectedDefense.resistance, setResistance]]}>
                  {resistanceIcon()}
                </ResetButton>
              </FieldWithTooltip>
              <VerticalChangeButtons setValue={setResistance} />
            </Field.Label>
            <Field.Value />
          </Field>

            <Field value={availableReduction}>
              <Field.Label>Redukcja</Field.Label>
              <Field.Value />
              {!bypassesDefense(damageType) && (
                <Field.Info>
                  <DefenseReductionInfoContent defense={remaining} selectedReductionType={reductionMode} />
                </Field.Info>
              )}
            </Field>
            <span className='text-sm'>Źródła objęte limitem odporności: {Math.min(spent.sources, RESISTANCE_SOURCE_LIMIT)} / {RESISTANCE_SOURCE_LIMIT}</span>
            <div className='flex gap-4 items-center justify-center'>
              <Label className='text-sm text-muted-foreground'>{gainIcon("size-10")}</Label>
              <ChangeButtons value={reductionIncreaseChangeAmount} setValue={setReductionIncreaseIfPositive} setChangeAmount={setReductionIncreaseChangeAmount} resetValue={0} />
            </div>
          </div>
        )}

        {baseDefense && remaining && (
          <DefenseProfileBreakdown base={baseDefense} sources={profileSources} effective={remaining} type={reductionMode}>
            {bypassesDefense(damageType)
              ? <p>Ten rodzaj obrażeń pomija odporność i redukcję.</p>
              : <p>Dostępna odporność {spent.sources < RESISTANCE_SOURCE_LIMIT ? Math.max(0, resistance) : 0} · dostępna redukcja {availableReduction}</p>}
            {resistance !== selectedDefense.resistance && <p>Ręczna korekta odporności: {selectedDefense.resistance} → {resistance}.</p>}
            {reductionIncrease !== 0 && <p>Ręczna premia ogólna do redukcji: +{reductionIncrease}.</p>}
            {(disabledGuards || staggered) && <p>{disabledGuards ? "Blok, parowanie i unik są wyłączone." : "Oszołomienie zmniejsza blok, parowanie i unik o połowę."}</p>}
          </DefenseProfileBreakdown>
        )}

        <div className='flex flex-wrap gap-2 items-end justify-center'>
          <label className='grid gap-1 text-sm'>
            Rodzaj obrażeń
            <select className='rounded-md border bg-background p-2' value={damageType} onChange={event => {
              const selected = damageTypes.find(type => type === event.target.value);
              if (selected) setDamageType(selected);
            }}>
              {damageTypes.map(type => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <label className='grid gap-1 text-sm'>
            Obrażenia przed redukcją
            <input className='w-20 rounded-md border bg-background p-2' type='number' min='1' step='1' value={rawDamage} onChange={event => setRawDamage(event.target.value)} />
          </label>
          <Button type='button' disabled={!canApplyDamage} onClick={applyDamage}>Rozlicz trafienie</Button>
        </div>
        <details className='text-sm'>
          <summary className='cursor-pointer'>Redukcja obrażeń krytycznych</summary>
          <div className='flex flex-wrap gap-2 mt-2'>
            <label className='grid gap-1'>
              Premia z krytyków wliczona w obrażenia
              <input className='w-20 rounded-md border bg-background p-2' type='number' min='0' max={amount || undefined} step='1' value={criticalBonus} onChange={event => setCriticalBonus(event.target.value)} />
            </label>
            <label className='grid gap-1'>
              Redukcja krytyków
              <input className='w-20 rounded-md border bg-background p-2' type='number' min='0' step='1' value={criticalReduction} onChange={event => setCriticalReduction(event.target.value)} />
            </label>
          </div>
        </details>
        {round === undefined && (
          <Button type='button' variant='outline' onClick={resetDefense}>Odśwież obronę</Button>
        )}
        {lastDamage && lastDamage.round === round && (
          <div role='status' className='text-sm'>
            <p>Obrażenia po redukcji: {lastDamage.dealt}</p>
            <p className='text-xs'>Wejściowe {lastDamage.raw} − redukcja krytyków {lastDamage.critical} − odporność {lastDamage.resistance}
              {' − '}redukcja {lastDamage.reduction} (parowanie {lastDamage.parry}) = {lastDamage.dealt}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
