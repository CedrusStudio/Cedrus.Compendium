import React from 'react';
import { render, screen, within } from '@testing-library/react';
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
    rollAction?: React.ReactNode;
  }) => {
    offenseHeaderSpy(props);

    return (
      <div>
        <div role='group' aria-label='Damage roll'>
          <button type='button' onClick={props.handleRoll}>Roll damage</button>
          <output>{props.totalResult()}</output>
          {props.rollAction}
        </div>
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
import { CombatRoundControls, CombatRoundProvider } from '@/application/characters/combat/CombatRound';

const breakdownButton = () => screen.getByRole('button', { name: 'Rozbicie obrażeń' });
const focusButton = () => screen.getByRole('button', { name: /Dolicz Skupienie na Broni/ });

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

    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByText('Hide description')).not.toBeInTheDocument();
    expect(offenseHeaderSpy.mock.calls[0][0]).toEqual(expect.objectContaining({ disableInfo: true }));
  });

  it('toggles the selected offense description visibility', async () => {
    const user = userEvent.setup();

    render(<OffenseCard offenses={[createOffense()]} />);

    await user.click(screen.getByRole('button', { name: 'Hide description' }));

    expect(screen.queryByText('Precise melee attack.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show description' })).toHaveAttribute('aria-expanded', 'false');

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
    const selectedBonus = () => latest().preset.pools[0].bonus;

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Dolicz Skupienie na Broni/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Rozpiska Skupienia na Broni')).not.toBeInTheDocument();
    expect(selectedBonus()).toBe(2);

    await user.click(breakdownButton());
    expect(screen.getByRole('dialog', { name: 'Rozbicie obrażeń' })).toBeVisible();
    expect(focusButton()).toHaveAttribute('aria-pressed', 'false');
    await user.click(focusButton());
    expect(focusButton()).toHaveAttribute('aria-pressed', 'true');
    expect(selectedBonus()).toBe(5);
    expect(first.leadingWeapon.bonus).toBe(2);
    expect(screen.getByText(/Profil do rzutu: 1k8\+5/)).toBeVisible();
    await user.keyboard('{Escape}');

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

    await user.click(breakdownButton());
    await user.click(focusButton());
    expect(selectedBonus()).toBe(2);
    expect(screen.getByRole('status')).toHaveTextContent(/^0$/);
    await user.click(focusButton());
    expect(selectedBonus()).toBe(5);
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Bow Shot' }));
    expect(selectedBonus()).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Sword Strike' }));
    expect(selectedBonus()).toBe(2);
    await user.click(breakdownButton());
    expect(focusButton()).toHaveAttribute('aria-pressed', 'false');
  });

  it('lets rolls and round records be used independently and records a single action', async () => {
    const user = userEvent.setup();
    render(
      <CombatRoundProvider>
        <CombatRoundControls />
        <OffenseCard offenses={[createOffense()]} />
      </CombatRoundProvider>,
    );

    expect(screen.queryByRole('button', { name: 'Zapisz w rundzie' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Zacznij walkę' }));
    const roll = within(screen.getByRole('group', { name: 'Damage roll' }));
    const attack = roll.getByRole('button', { name: 'Zapisz w rundzie' });
    const history = within(screen.getByRole('region', { name: 'Historia akcji' }));
    await user.click(roll.getByRole('button', { name: 'Roll damage' }));
    expect(attack).toBeEnabled();
    expect(history.queryByText('Sword Strike · Standardowa')).not.toBeInTheDocument();

    await user.dblClick(attack);
    expect(history.getAllByText('Sword Strike · Standardowa')).toHaveLength(1);
    expect(attack).toBeDisabled();
    await user.click(roll.getByRole('button', { name: 'Roll damage' }));
    expect(history.getAllByText('Sword Strike · Standardowa')).toHaveLength(1);

    await user.click(history.getByRole('button', { name: 'Cofnij' }));
    expect(attack).toBeEnabled();
    expect(history.queryByText('Sword Strike · Standardowa')).not.toBeInTheDocument();
  });

  it('keeps the saved critical roll after a reroll and starts the next round without dice', async () => {
    const user = userEvent.setup();
    const profile = createOffense();
    render(
      <CombatRoundProvider>
        <CombatRoundControls />
        <OffenseCard offenses={[profile]} />
      </CombatRoundProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Zacznij walkę' }));
    const roll = screen.getByRole('button', { name: 'Roll damage' });
    const save = screen.getByRole('button', { name: 'Zapisz w rundzie' });
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try
    {
      await user.click(roll);
      await user.click(save);
      random.mockReturnValue(0);
      await user.click(roll);
      expect(within(screen.getByRole('group', { name: 'Damage roll' })).getByRole('status')).toHaveTextContent(/^4$/);
      await user.click(screen.getByRole('button', { name: 'Następna runda' }));
      await user.click(save);
      await user.click(screen.getByRole('button', { name: 'Historia rund' }));
      const log = within(screen.getByRole('dialog', { name: 'Historia rund' }));
      expect(log.getByText('Bez rzutu')).toBeVisible();
      await user.click(log.getByText('Runda 1'));
      expect(log.getByText('19 obr.')).toBeVisible();
      await user.click(log.getByText('Kości i premie'));
      expect(log.getByText('Kryt. +1')).toBeVisible();
      expect(log.getByText('Premia +2')).toBeVisible();
      expect(log.getByLabelText('krytyk')).toBeVisible();
    }
    finally
    {
      random.mockRestore();
    }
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
    await user.click(breakdownButton());
    await user.click(focusButton());
    expect(offenseHeaderSpy.mock.lastCall?.[0].preset.pools[0].bonus).toBe(5);

    rerender(<OffenseCard offenses={[first, duplicate]} weaponFocus={3} />);
    expect(screen.queryByRole('button', { name: /Dolicz Skupienie na Broni/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Doliczanie Skupienia wymaga unikalnego identyfikatora/)).toBeVisible();
    expect(offenseHeaderSpy.mock.lastCall?.[0].preset.pools[0].bonus).toBe(2);

    rerender(<OffenseCard offenses={[first]} weaponFocus={3} />);
    expect(focusButton()).toHaveAttribute('aria-pressed', 'false');
    expect(offenseHeaderSpy.mock.lastCall?.[0].preset.pools[0].bonus).toBe(2);
  });

  it('shows both weapon pools with independent die counts and total bonuses', async () => {
    const user = userEvent.setup();
    const first = createOffense();
    const twoWeapons = createOffense({
      secondaryWeapon: { ...first.leadingWeapon, amount: 2, bonus: -1, isPhantom: true },
    });
    render(<OffenseCard offenses={[twoWeapons]} weaponFocus={3} />);

    const weaponPools = () => offenseHeaderSpy.mock.lastCall?.[0].preset.pools.slice(0, 2);
    expect(weaponPools()).toMatchObject([{ amount: 1, bonus: 2 }, { amount: 2, bonus: -1 }]);

    await user.click(breakdownButton());
    await user.click(focusButton());
    expect(weaponPools()).toMatchObject([{ amount: 1, bonus: 5 }, { amount: 2, bonus: 2 }]);
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Edit Secondary' }));
    expect(weaponPools()).toMatchObject([{ amount: 1, bonus: 5 }, { amount: 3, bonus: 3 }]);
  });

  it('retains a flat pool when no weapon dice are rolled', async () => {
    const user = userEvent.setup();
    const profile = createOffense();
    profile.leadingWeapon.amount = 0;
    profile.damageBonus = { amount: 0, grade: 4, bonus: 5, isPhantom: false };
    render(<OffenseCard offenses={[profile]} weaponFocus={2} />);
    await user.click(breakdownButton());
    await user.click(focusButton());
    await user.keyboard('{Escape}');
    expect(screen.getByRole('status')).toHaveTextContent(/^0$/);
    await user.click(screen.getByRole('button', { name: 'Roll damage' }));
    expect(screen.getByRole('status')).toHaveTextContent(/^5$/);
  });

  it('keeps the explicit increment separate from an edited weapon bonus and preserves die count', async () => {
    const user = userEvent.setup();
    render(<OffenseCard offenses={[createOffense()]} weaponFocus={2} />);
    const latestPool = () => offenseHeaderSpy.mock.lastCall?.[0].preset.pools[0];

    await user.click(breakdownButton());
    await user.click(focusButton());
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Edit Leading' }));
    await user.click(screen.getByRole('button', { name: 'Zero Leading bonus' }));
    expect(latestPool()).toMatchObject({ amount: 2, bonus: 2 });

    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try
    {
      await user.click(screen.getByRole('button', { name: 'Roll damage' }));
      expect(screen.getByRole('status')).toHaveTextContent('7');
      await user.click(breakdownButton());
      await user.click(focusButton());
      await user.keyboard('{Escape}');
      expect(latestPool().bonus).toBe(0);
      await user.click(screen.getByRole('button', { name: 'Roll damage' }));
      expect(screen.getByRole('status')).toHaveTextContent('3');
      await user.click(breakdownButton());
      await user.click(focusButton());
      expect(latestPool()).toMatchObject({ amount: 2, bonus: 2 });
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
