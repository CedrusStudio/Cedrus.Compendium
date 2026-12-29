import { Button } from '@/ui/button';
import { cn } from '@/lib/utils';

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

export function ProfileEffectLabel({ state }: { state: keyof typeof profileStateLabels })
{
  return (
    <span className={cn(
      'text-xs font-medium',
      state === 'effective' ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground',
    )}>
      {profileStateLabels[state]}
    </span>
  );
}
