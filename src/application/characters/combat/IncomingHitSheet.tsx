import { Calculator } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/ui/sheet';
import type { DamageType } from '@/domain/combat-lab/effects/Effect';

export const damageTypes = ['zwyczajne', 'blokowane', 'bezpośrednie', 'nieuchronne', 'śmiertelne'] as const satisfies readonly DamageType[];
const fieldClassName = 'min-h-11 w-full min-w-0 rounded-md border bg-background px-3 text-base focus-visible:outline-ring';

export type IncomingHitResult = {
  raw: number;
  critical: number;
  resistance: number;
  reduction: number;
  parry: number;
  dealt: number;
};

type IncomingHitSheetProps = {
  damageType: DamageType;
  onDamageTypeChange: (type: DamageType) => void;
  onApplyDamage: (raw: number, criticalBonus: number, criticalReduction: number) => void;
  result?: IncomingHitResult;
  onResetDefense?: () => void;
  children?: ReactNode;
};

export default function IncomingHitSheet({ damageType, onDamageTypeChange, onApplyDamage, result, onResetDefense, children }: IncomingHitSheetProps)
{
  const [rawDamage, setRawDamage] = useState('1');
  const [criticalBonus, setCriticalBonus] = useState('0');
  const [criticalReduction, setCriticalReduction] = useState('0');
  const amount = Number(rawDamage);
  const bonus = Number(criticalBonus);
  const reduction = Number(criticalReduction);
  const canApplyDamage = Number.isSafeInteger(amount) && amount > 0
    && Number.isSafeInteger(bonus) && bonus >= 0 && bonus <= amount
    && Number.isSafeInteger(reduction) && reduction >= 0;

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type='button' variant='ghost' size='icon' className='size-11 text-muted-foreground' aria-label='Otwórz rozliczenie trafienia' title='Rozliczenie trafienia'>
          <Calculator className='size-4' aria-hidden='true' />
        </Button>
      </SheetTrigger>
      <SheetContent className='sm:max-w-md'>
        <SheetHeader>
          <SheetTitle>Rozliczenie trafienia</SheetTitle>
          <SheetDescription>Obrażenia po redukcji obciążą barierę lub zdrowie zgodnie z rodzajem trafienia.</SheetDescription>
        </SheetHeader>
        <form className='grid gap-4 px-4 pb-4' onSubmit={event => {
          event.preventDefault();
          if (!canApplyDamage) return;
          onApplyDamage(amount, bonus, reduction);
          setCriticalBonus('0');
        }}>
          <label className='grid gap-1.5 text-sm font-medium'>
            Rodzaj obrażeń
            <select className={fieldClassName} value={damageType} onChange={event => {
              const selected = damageTypes.find(type => type === event.target.value);
              if (selected) onDamageTypeChange(selected);
            }}>
              {damageTypes.map(type => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <label className='grid gap-1.5 text-sm font-medium'>
            Obrażenia przed redukcją
            <input className={fieldClassName} type='number' min='1' step='1' value={rawDamage} onChange={event => setRawDamage(event.target.value)} />
          </label>
          <details className='rounded-lg border bg-muted/40 text-sm'>
            <summary className='min-h-11 cursor-pointer px-3 py-3 font-medium'>Redukcja obrażeń krytycznych</summary>
            <div className='grid gap-3 px-3 pb-3'>
              <label className='grid gap-1.5'>
                Premia z krytyków wliczona w obrażenia
                <input className={fieldClassName} type='number' min='0' max={amount || undefined} step='1' value={criticalBonus} onChange={event => setCriticalBonus(event.target.value)} />
              </label>
              <label className='grid gap-1.5'>
                Redukcja krytyków
                <input className={fieldClassName} type='number' min='0' step='1' value={criticalReduction} onChange={event => setCriticalReduction(event.target.value)} />
              </label>
            </div>
          </details>
          {children}
          <Button type='submit' disabled={!canApplyDamage} className='min-h-11'>Rozlicz trafienie</Button>
          {result && (
            <div role='status' className='space-y-1 break-words rounded-lg border bg-muted/50 p-3'>
              <p className='text-sm font-semibold'>Obrażenia po redukcji: {result.dealt}</p>
              <p className='text-xs text-muted-foreground'>Wejściowe {result.raw} − redukcja krytyków {result.critical} − odporność {result.resistance}
                {' − '}redukcja {result.reduction} (parowanie {result.parry}) = {result.dealt}</p>
            </div>
          )}
          {onResetDefense && (
            <Button type='button' variant='outline' onClick={onResetDefense}>Odśwież obronę</Button>
          )}
        </form>
      </SheetContent>
    </Sheet>
  );
}
