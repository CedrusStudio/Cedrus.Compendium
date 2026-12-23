"use client";

import { calculateTotalHealth, Health } from '@/domain/characters/combat/Health';
import { Statistic } from '@/domain/characters/statistics/Statistic';
import { DataCard } from '@/common/components/cards/DataCard';
import { Field } from "@/common/components/fields";
import { useState } from 'react';
import ChangeButtons from '@/common/components/buttons/ChangeButtons';
import { Label } from '@/ui/label';
import { displayedText } from '@/common/translations';
import { gainIcon, lossIcon } from '@/common/icons';
import { DispatchSetInput, setIf } from '@/common/global/resolveSetState';
import { Badge } from '@/ui/badge';

type HealthCardProps = 
{
  health: Health;
  healthIncrease?: number;
  onHealthIncreaseChange?: React.Dispatch<React.SetStateAction<number>>;
  damageTaken?: number;
  onDamageTakenChange?: React.Dispatch<React.SetStateAction<number>>;
  constitution: Statistic;
  fortitude: Statistic;
};

export default function HealthCard(input: HealthCardProps)
{
  const totalHealth = calculateTotalHealth(input.health, input.constitution, input.fortitude);
  const [localIncrease, setLocalIncrease] = useState<number>(0);
  const healthIncrease = input.healthIncrease ?? localIncrease;
  const setHealthIncrease = input.onHealthIncreaseChange ?? setLocalIncrease;
  const [healthIncreaseChangeAmount, setHealthIncreaseChangeAmount] = useState<number>(1);
  const [localDamage, setLocalDamage] = useState<number>(0);
  const damageTaken = input.damageTaken ?? localDamage;
  const setDamageTaken = input.onDamageTakenChange ?? setLocalDamage;
  const [damageTakenChangeAmount, setDamageTakenChangeAmount] = useState<number>(1);

  function setHealthIncreaseIfPositive(dispatchInput: DispatchSetInput<number>) 
  {
    setIf(newValue => newValue >= 0, (value) => setHealthIncrease(value), dispatchInput, healthIncrease);
  }

  function setDamageTakenIfPositive(dispatchInput: DispatchSetInput<number>) 
  {
    setIf(newValue => newValue >= 0, (value) => setDamageTaken(value), dispatchInput, damageTaken);
  }

  return (
    <DataCard
      title={displayedText.health}
      icon={
        <Badge
          variant="outline"
          className='font-mono uppercase mt-1.5'
          aria-label={`${displayedText.recoveryLevel}: ${input.health.recoveryLevel}`}
          title={displayedText.recoveryLevel}
        >
          {`PL ${input.health.recoveryLevel}`}
        </Badge>
      }
      headerClassName='place-items-center'
      variant="muted"
      contentClassName='flex flex-col lg:flex-row gap-6 place-content-center h-full gap-y-4'
    >

      <div className='flex flex-row place-content-center place-items-center'>

          <Field value={totalHealth + healthIncrease - damageTaken} className='gap-x-0' valueClassName='mx-2'>
            <Field.Value />
            <Field.Info>
              <CurrentHealthInfoContent totalHealth={totalHealth} damageTaken={damageTaken} healthIncrease={healthIncrease} />
            </Field.Info>
          </Field>

          <span>/</span>

          <Field value={totalHealth} className='gap-x-0' valueClassName='mx-2'>
            <Field.Value />
            <Field.Info>
              <HealthInfoContent health={input.health} />
            </Field.Info>
          </Field>
        </div>

        <div className='flex flex-col gap-y-2'>
          <div className='flex gap-4 items-center justify-center'>
            <Label className='text-sm text-muted-foreground'>{gainIcon("size-10")}</Label>
            <ChangeButtons value={healthIncreaseChangeAmount} setValue={setHealthIncreaseIfPositive} setChangeAmount={setHealthIncreaseChangeAmount} resetValue={0} />
          </div>
          <div className='flex gap-4 items-center justify-center'>
            <Label className='text-sm text-muted-foreground'>{lossIcon("size-10")}</Label>
            <ChangeButtons value={damageTakenChangeAmount} setValue={setDamageTakenIfPositive} setChangeAmount={setDamageTakenChangeAmount} resetValue={0} />
          </div>
        </div>

      </DataCard>
    )
  };

function HealthInfoContent(input: { health: Health })
{
  return (
    <div className='flex flex-wrap flex-col place-content-center place-items-start'>
    {
      Object.entries(input.health)
        .filter(([name]) => name !== 'barrier')
        .map(([name, value]) => (
          <Field key={name} value={value}>
            <Field.Label className="w-30">{displayedText[name as keyof typeof displayedText]}</Field.Label>
            <Field.Value />
          </Field>
        ))
    }
    </div>
  );
};

function CurrentHealthInfoContent(input: { totalHealth: number, damageTaken: number, healthIncrease: number })
{
  return (
    <div className='flex flex-wrap flex-col place-content-center place-items-start'>

      <Field key="totalHealth" value={input.totalHealth}>
        <Field.Label className="w-24">{displayedText.sum}</Field.Label>
        <Field.Value />
      </Field>

      <Field key="healthIncrease" value={input.healthIncrease} valueClassName='text-green-600'>
        <Field.Label className="w-24">{displayedText.increase}</Field.Label>
        <Field.Value />
      </Field>

      <Field key="damageTaken" value={input.damageTaken} valueClassName='text-red-500'>
        <Field.Label className="w-24">{displayedText.damage}</Field.Label>
        <Field.Value />
      </Field>

    </div>
  );
};