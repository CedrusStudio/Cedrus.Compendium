import { Button } from '@/ui/button';
import { cn } from '@/lib/utils';
import { CircleCheck, Clock3 } from 'lucide-react';

type ProfileActionProps =
{
  name: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
};

export function ProfileAction({ name, active, disabled, onClick }: ProfileActionProps)
{
  const action = active ? 'Wycofaj' : 'Zastosuj';

  return (
    <Button
      type='button'
      size='sm'
      variant={active ? 'ghost' : 'outline'}
      className='min-h-9 pointer-coarse:min-h-11'
      aria-label={`${action} ${name}`}
      disabled={disabled}
      onClick={onClick}
    >
      {action}
    </Button>
  );
}

const profileStateLabels = {
  effective: 'Działa',
  waiting: 'Oczekuje',
  inactive: 'Wyłączony',
};

export function ProfileEffectLabel({ state, label }: { state: keyof typeof profileStateLabels; label?: string })
{
  return (
    <span className={cn(
      'inline-flex shrink-0 items-center gap-1 rounded-full text-xs font-semibold',
      state === 'effective' && 'bg-emerald-100 px-2 py-1 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-300',
      state === 'waiting' && 'bg-amber-100 px-2 py-1 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200',
      state === 'inactive' && 'text-muted-foreground',
    )}>
      {state === 'effective' && <CircleCheck aria-hidden className="size-3.5" />}
      {state === 'waiting' && <Clock3 aria-hidden className="size-3.5" />}
      {label ?? profileStateLabels[state]}
    </span>
  );
}
