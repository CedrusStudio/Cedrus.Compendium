import { toOffenseString, type WeaponOffense } from '@/domain/characters/combat/Offense';

type WeaponFocusBreakdownProps =
{
  leading: WeaponOffense;
  secondary?: WeaponOffense;
  grade: number;
  applied: boolean;
};

const signed = new Intl.NumberFormat('pl-PL', { signDisplay: 'always' });

export function WeaponFocusBreakdown({ leading, secondary, grade, applied }: WeaponFocusBreakdownProps)
{
  if (grade <= 0) return null;

  const weapons = [{ label: 'Broń główna', weapon: leading }];
  if (secondary) weapons.push({ label: 'Broń dodatkowa', weapon: secondary });

  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2" aria-label="Rozpiska Skupienia na Broni">
      {weapons.map(({ label, weapon }) => (
        <div key={label} className="min-w-0 rounded-md border p-2">
          <dt className="flex flex-wrap justify-between gap-x-2 font-medium">
            {label} <span>{toOffenseString(weapon) || "—"}</span>
          </dt>
          <dd className="break-words text-muted-foreground">
            Liczba kości {weapon.amount} · łączna premia na kość {signed.format(weapon.bonus)}
          </dd>
          <dd className="break-words text-muted-foreground">
            {applied ? 'Doliczone Skupienie na Broni' : 'Domyślnie uwzględnione Skupienie na Broni'}
            {' '}{signed.format(grade)} na kość × {weapon.amount} = {signed.format(grade * weapon.amount)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
