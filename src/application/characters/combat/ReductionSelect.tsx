import { reductionIcons } from '@/common/icons';
import { calculateSelectedReduction, type Defense, type ReductionType } from '@/domain/characters/combat/Defense';
import { bypassesDefense, reductionModeFor } from '@/domain/characters/combat/DefenseResolution';
import type { DamageType } from '@/domain/combat-lab/effects/Effect';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/ui/select';
import { damageTypes } from './IncomingHitSheet';

const reducibleTypes = damageTypes.filter(type => !bypassesDefense(type));
const labels: Record<ReductionType, string> = {
  full: 'Redukcja pełna',
  block: 'Redukcja blokowalna',
  direct: 'Redukcja bezpośrednia',
};

type ReductionSelectProps = {
  remaining: Defense;
  damageType: DamageType;
  onChange: (type: DamageType) => void;
};

export default function ReductionSelect({ remaining, damageType, onChange }: ReductionSelectProps)
{
  const bypassed = bypassesDefense(damageType);
  const mode = reductionModeFor(damageType);
  const available = (type: ReductionType) => Math.max(0, calculateSelectedReduction(remaining, type));
  const value = bypassed ? 0 : available(mode);
  const label = bypassed ? `Pominięta redukcja – obrażenia ${damageType}` : labels[mode];

  return (
    <Select value={bypassed ? '' : damageType} onValueChange={next => {
      const selected = reducibleTypes.find(type => type === next);
      if (selected) onChange(selected);
    }}>
      <SelectTrigger
        aria-label={`${label}: ${value}`}
        title={label}
        className="grid w-full grid-cols-[minmax(0,1fr)_max-content_minmax(1.5rem,1fr)] gap-0 px-2 py-0 text-lg font-semibold tabular-nums data-[size=default]:h-10 [&>svg]:justify-self-end"
      >
        <span className="col-start-2">{value}</span>
      </SelectTrigger>
      <SelectContent align="center">
        {reducibleTypes.map(type => {
          const option = reductionModeFor(type);
          const amount = available(option);
          return (
            <SelectItem key={type} value={type} textValue={labels[option]} title={labels[option]}
              className="min-h-11 text-base font-semibold tabular-nums [&>span:last-child]:w-full [&>span:last-child]:justify-between">
              <span className="sr-only">{labels[option]}: </span>
              <span aria-hidden="true">{reductionIcons[option]}</span>
              {amount}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
