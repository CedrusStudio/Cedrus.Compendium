import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import type { Offense, WeaponOffense } from '@/domain/characters/combat/Offense';

const offenseHeaderSpy = vi.fn();

vi.mock('@/common/translations', () => ({
  displayedText: {
    offense: 'Offense',
    leading: 'Leading',
    secondary: 'Secondary',
    hideDescription: 'Hide description',
    showDescription: 'Show description',
  },
}));

vi.mock('@/ui/card', () => ({
  Card: ({ children, className }: React.HTMLAttributes<HTMLDivElement>) => <section className={className}>{children}</section>,
  CardHeader: ({ children, className }: React.HTMLAttributes<HTMLDivElement>) => <div className={className}>{children}</div>,
  CardContent: ({ children, className }: React.HTMLAttributes<HTMLDivElement>) => <div className={className}>{children}</div>,
  CardTitle: ({ children, className }: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className={className}>{children}</h2>,
}));

vi.mock('@/ui/button', () => ({
  Button: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props}>{children}</button>,
}));

vi.mock('@/common/icons', () => ({
  showHideIcon: (isHidden: boolean) => <span aria-hidden='true'>{isHidden ? 'show-icon' : 'hide-icon'}</span>,
}));

vi.mock('@/application/characters/combat/offense/OffenseHeader', () => ({
  __esModule: true,
  default: (props: {
    offenses: Offense[];
    selectedOffenseIndex: number;
    setSelectedOffenseIndex: (index: number) => void;
    disableInfo?: boolean;
    handleRoll: () => void;
    totalResult: () => number;
  }) => {
    offenseHeaderSpy(props);

    return (
      <div>
        <button type='button' onClick={props.handleRoll}>Roll damage</button>
        <output>{props.totalResult()}</output>
        {
          props.offenses.length > 1 && (
            <div data-testid='offense-select'>
              <span>{props.offenses[props.selectedOffenseIndex]?.name}</span>
              {
                props.offenses.map((offense, index) => (
                  <button key={offense.name} type='button' onClick={() => props.setSelectedOffenseIndex(index)}>
                    {offense.name}
                  </button>
                ))
              }
            </div>
          )
        }
      </div>
    );
  },
}));

vi.mock('@/application/characters/combat/offense/WeaponDamageWithCriticalSubcard', () => ({
  WeaponDamageWithCriticalSubcard: ({ name, setOffense }: {
    name: string;
    setOffense: React.Dispatch<React.SetStateAction<WeaponOffense>>;
  }) => (
    <>
      <button type="button" onClick={() => setOffense(weapon => ({ ...weapon, amount: weapon.amount + 1, bonus: weapon.bonus + 1 }))}>
        Edit {name}
      </button>
      <button type="button" onClick={() => setOffense(weapon => ({ ...weapon, bonus: 0 }))}>
        Zero {name} bonus
      </button>
    </>
  ),
}));

vi.mock('@/application/characters/combat/offense/DamageBonusSubcard', () => ({
  __esModule: true,
  default: () => <div>Damage bonus</div>,
}));

import OffenseCard from '@/application/characters/combat/offense/OffenseCard';

function createOffense(overrides: Partial<Offense> = {}): Offense
{
  return {
    id: 'offense-1',
    name: 'Sword Strike',
    description: 'Precise melee attack.',
    leadingWeapon: {
      amount: 1,
      grade: 4,
      bonus: 2,
      isPhantom: false,
      critical: { power: 1, range: 2 },
    },
    secondaryWeapon: undefined,
    damageBonus: {
      amount: 1,
      grade: 4,
      bonus: 0,
      isPhantom: false,
    },
    additionalDamageBonus: undefined,
    ...overrides,
  };
}

describe('OffenseCard', () => {
  it('renders nothing when there are no offenses', () => {
    const { container } = render(<OffenseCard offenses={[]} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('offense-select')).not.toBeInTheDocument();
  });

  it('hides the offense selector when there is only one offense and shows the description by default', () => {
    render(<OffenseCard offenses={[createOffense()]} />);

    expect(screen.queryByTestId('offense-select')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText('Precise melee attack.')).toBeInTheDocument();
    const toggleButton = screen.getByRole('button', { name: 'Hide description' });

    expect(toggleButton).toHaveClass('absolute', 'right-0');
    expect(screen.queryByText('Hide description')).not.toBeInTheDocument();
    expect(offenseHeaderSpy.mock.calls[0][0]).toEqual(expect.objectContaining({ disableInfo: true }));
  });

  it('toggles the selected offense description visibility', async () => {
    const user = userEvent.setup();

    render(<OffenseCard offenses={[createOffense()]} />);

    await user.click(screen.getByRole('button', { name: 'Hide description' }));

    expect(screen.queryByText('Precise melee attack.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show description' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show description' }));

    expect(screen.getByText('Precise melee attack.')).toBeInTheDocument();
  });

  it('shows the selector for multiple offenses and resets the description to visible when the selection changes', async () => {
    const user = userEvent.setup();
    const firstOffense = createOffense();
    const secondOffense = createOffense({
      id: 'offense-2',
      name: 'Bow Shot',
      description: 'Careful ranged attack.',
    });

    render(<OffenseCard offenses={[firstOffense, secondOffense]} />);

    expect(screen.getByTestId('offense-select')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Hide description' }));

    expect(screen.queryByText('Precise melee attack.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Bow Shot' }));

    expect(screen.getByText('Careful ranged attack.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide description' })).toBeInTheDocument();
  });

  it('compares weapon dice explicitly and clears the choice when switching sets', async () => {
    const user = userEvent.setup();
    const first = createOffense();
    const second = createOffense({ id: 'offense-2', name: 'Bow Shot' });
    render(<OffenseCard offenses={[first, second]} weaponFocus={3} />);

    const latest = () => offenseHeaderSpy.mock.lastCall?.[0];
    const toggle = () => screen.getByRole('checkbox', { name: /Dolicz Skupienie na Broni/ });
    const selectedBonus = () => latest().preset.pools[0].bonus;

    expect(toggle()).not.toBeChecked();
    expect(selectedBonus()).toBe(2);
    expect(screen.getByText('Domyślnie uwzględnione Skupienie na Broni +3 na kość × 1 = +3')).toBeInTheDocument();

    await user.click(toggle());
    expect(toggle()).toBeChecked();
    expect(selectedBonus()).toBe(5);
    expect(first.leadingWeapon.bonus).toBe(2);
    expect(screen.getByText('Doliczone Skupienie na Broni +3 na kość × 1 = +3')).toBeInTheDocument();

    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try
    {
      await user.click(screen.getByRole('button', { name: 'Roll damage' }));
      expect(screen.getByRole('status')).toHaveTextContent('7');
    }
    finally
    {
      random.mockRestore();
    }

    await user.click(toggle());
    expect(selectedBonus()).toBe(2);
    await user.click(toggle());
    expect(selectedBonus()).toBe(5);

    await user.click(screen.getByRole('button', { name: 'Bow Shot' }));
    expect(toggle()).not.toBeChecked();
    expect(selectedBonus()).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Sword Strike' }));
    expect(toggle()).not.toBeChecked();
    expect(selectedBonus()).toBe(2);
  });

  it('previews Cios za ciosem and resets the explicit melee choice when changing profiles', async () => {
    const user = userEvent.setup();
    const first = createOffense();
    const second = createOffense({ id: 'offense-2', name: 'Bow Shot' });
    render(<OffenseCard offenses={[first, second]} followUpStrike={2} />);

    const meleeChoice = screen.getByRole('checkbox', { name: 'Broń do walki wręcz' });
    expect(meleeChoice).not.toBeChecked();
    expect(screen.getByText(/Cios za ciosem.*k6/)).toBeInTheDocument();

    await user.click(meleeChoice);
    expect(meleeChoice).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Bow Shot' }));
    expect(meleeChoice).not.toBeChecked();
  });

  it('adds and displays the bonus die when the selected melee attack rolls a pair', async () => {
    const user = userEvent.setup();
    const baseOffense = createOffense();
    const meleeOffense = {
      ...baseOffense,
      leadingWeapon: { ...baseOffense.leadingWeapon, amount: 2 },
      damageBonus: { ...baseOffense.damageBonus, amount: 0 },
    };
    render(<OffenseCard offenses={[meleeOffense]} followUpStrike={2} />);
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try
    {
      const roll = screen.getByRole('button', { name: 'Roll damage' });
      await user.click(roll);
      expect(screen.getByRole('status')).toHaveTextContent('6');
      expect(screen.queryByText(/Dodatkowe obrażenia z dubletu/)).not.toBeInTheDocument();

      await user.click(screen.getByRole('checkbox', { name: 'Broń do walki wręcz' }));
      await user.click(roll);
      expect(screen.getByRole('status')).toHaveTextContent('7');
      expect(screen.getByText('Dodatkowe obrażenia z dubletu +1')).toBeInTheDocument();
    }
    finally
    {
      random.mockRestore();
    }
  });

  it('hides Cios za ciosem for an explicitly ranged profile', () => {
    render(<OffenseCard offenses={[createOffense()]} followUpStrike={2} melee={false} />);

    expect(screen.queryByRole('checkbox', { name: 'Broń do walki wręcz' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Cios za ciosem/)).not.toBeInTheDocument();
  });

  it('disables a comparison when the current profile ID becomes ambiguous', async () => {
    const user = userEvent.setup();
    const first = createOffense();
    const duplicate = createOffense({ name: 'Bow Shot' });
    const { rerender } = render(<OffenseCard offenses={[first]} weaponFocus={3} />);
    await user.click(screen.getByRole('checkbox', { name: /Dolicz Skupienie na Broni/ }));
    expect(offenseHeaderSpy.mock.lastCall?.[0].preset.pools[0].bonus).toBe(5);

    rerender(<OffenseCard offenses={[first, duplicate]} weaponFocus={3} />);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText(/Kilka profili ma ten sam identyfikator/)).toBeInTheDocument();
    expect(offenseHeaderSpy.mock.lastCall?.[0].preset.pools[0].bonus).toBe(2);

    rerender(<OffenseCard offenses={[first]} weaponFocus={3} />);
    expect(screen.getByRole('checkbox', { name: /Dolicz Skupienie na Broni/ })).not.toBeChecked();
    expect(offenseHeaderSpy.mock.lastCall?.[0].preset.pools[0].bonus).toBe(2);
  });

  it('shows both weapon pools with independent die counts and total bonuses', async () => {
    const user = userEvent.setup();
    const first = createOffense();
    const twoWeapons = createOffense({
      secondaryWeapon: { ...first.leadingWeapon, amount: 2, bonus: -1, isPhantom: true },
    });
    render(<OffenseCard offenses={[twoWeapons]} weaponFocus={3} />);

    expect(screen.getByText(/Liczba kości 1 .* łączna premia na kość \+2/)).toBeInTheDocument();
    expect(screen.getByText(/Liczba kości 2 .* łączna premia na kość -1/)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Dolicz Skupienie na Broni/ }));
    expect(screen.getByText(/Liczba kości 1 .* łączna premia na kość \+5/)).toBeInTheDocument();
    expect(screen.getByText(/Liczba kości 2 .* łączna premia na kość \+2/)).toBeInTheDocument();
    expect(screen.getByText('Doliczone Skupienie na Broni +3 na kość × 2 = +6')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit Secondary' }));
    expect(screen.getByText(/Liczba kości 3 .* łączna premia na kość \+3/)).toBeInTheDocument();
    expect(screen.getByText('Doliczone Skupienie na Broni +3 na kość × 3 = +9')).toBeInTheDocument();
  });

  it('retains a flat pool when no weapon dice are rolled', async () => {
    const user = userEvent.setup();
    const profile = createOffense();
    profile.leadingWeapon.amount = 0;
    profile.damageBonus = { amount: 0, grade: 4, bonus: 5, isPhantom: false };
    render(<OffenseCard offenses={[profile]} weaponFocus={2} />);
    await user.click(screen.getByRole('checkbox', { name: /Dolicz Skupienie na Broni/ }));
    expect(screen.getByRole('status')).toHaveTextContent(/^0$/);
    await user.click(screen.getByRole('button', { name: 'Roll damage' }));
    expect(screen.getByRole('status')).toHaveTextContent(/^5$/);
  });

  it('keeps the explicit increment separate from an edited weapon bonus and preserves die count', async () => {
    const user = userEvent.setup();
    render(<OffenseCard offenses={[createOffense()]} weaponFocus={2} />);
    const toggle = screen.getByRole('checkbox', { name: /Dolicz Skupienie na Broni/ });
    const latestPool = () => offenseHeaderSpy.mock.lastCall?.[0].preset.pools[0];

    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Edit Leading' }));
    await user.click(screen.getByRole('button', { name: 'Zero Leading bonus' }));
    expect(latestPool().bonus).toBe(2);
    expect(screen.getByText('Doliczone Skupienie na Broni +2 na kość × 2 = +4')).toBeInTheDocument();

    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try
    {
      await user.click(screen.getByRole('button', { name: 'Roll damage' }));
      expect(screen.getByRole('status')).toHaveTextContent('7');
      await user.click(toggle);
      expect(latestPool().bonus).toBe(0);
      await user.click(screen.getByRole('button', { name: 'Roll damage' }));
      expect(screen.getByRole('status')).toHaveTextContent('3');
      await user.click(toggle);
      expect(latestPool().bonus).toBe(2);
      expect(screen.getByText('Doliczone Skupienie na Broni +2 na kość × 2 = +4')).toBeInTheDocument();
    }
    finally
    {
      random.mockRestore();
    }
  });

  it('hides the description control when the selected offense has no description', () => {
    render(<OffenseCard offenses={[createOffense({ description: '   ' })]} />);

    expect(screen.queryByRole('button', { name: 'Hide description' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show description' })).not.toBeInTheDocument();
  });
});