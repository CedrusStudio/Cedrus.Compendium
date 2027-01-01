import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import type { Defense } from '@/domain/characters/combat/Defense';
import { RESISTANCE_SOURCE_LIMIT } from '@/domain/characters/combat/DefenseResolution';
import { createDefaultBuffProfile } from '@/domain/characters/buffs/BuffProfile';
import { applyDefenseBuff } from '@/domain/characters/buffs/applyBuffProfile';
import DefenseCard from '@/application/characters/combat/DefenseCard';

const selectOneOfSpy = vi.fn();

vi.mock('@/common/translations', () => ({
  displayedText: {
    defense: 'Defense',
    immunity: 'Immunity',
    resistance: 'Resistance',
    hideDescription: 'Hide description',
    showDescription: 'Show description',
  },
}));

vi.mock('@/common/components/selects/SelectOneOf', () => ({
  __esModule: true,
  default: (props: { items: Defense[]; index: number; setIndex: (index: number) => void; disableInfo?: boolean }) => {
    selectOneOfSpy(props);

    return (
      <div data-testid='defense-select'>
        <span>{props.items[props.index]?.name}</span>
        {
          props.items.map((item, index) => (
            <button key={item.id} type='button' onClick={() => props.setIndex(index)}>
              {item.name}
            </button>
          ))
        }
      </div>
    );
  },
}));

function createDefense(overrides: Partial<Defense> = {}): Defense
{
  return {
    id: 'defense-1',
    name: 'Shield Wall',
    description: 'Steady defensive posture.',
    immunity: 2,
    resistance: 3,
    protection: 4,
    block: 5,
    parry: 6,
    dodge: 7,
    bonus: 1,
    ...overrides,
  };
}

describe('DefenseCard', () => {
  it('applies P15 through a shared pool and spends fresh protection next round', async () => {
    const user = userEvent.setup();
    const onApplyDamage = vi.fn();
    const defenses = [createDefense({ resistance: 0, protection: 12, block: 0, parry: 0, dodge: 0, bonus: 0 })];
    const { rerender } = render(<DefenseCard defenses={defenses} round={1} onApplyDamage={onApplyDamage} />);
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.queryByText(/Źródła objęte limitem odporności/)).not.toBeInTheDocument();
    const sheetTrigger = screen.getByRole('button', { name: 'Otwórz rozliczenie trafienia' });
    await user.click(sheetTrigger);
    const damage = screen.getByRole('spinbutton', { name: 'Obrażenia przed redukcją' });
    const apply = screen.getByRole('button', { name: 'Rozlicz trafienie' });

    await user.clear(damage);
    await user.type(damage, '10');
    await user.click(apply);
    await user.clear(damage);
    await user.type(damage, '21');
    await user.click(apply);
    expect(onApplyDamage.mock.calls.map(([hit, bypass]) => [hit.dealt, bypass])).toEqual([[0, false], [19, false]]);

    rerender(<DefenseCard defenses={defenses} round={2} onApplyDamage={onApplyDamage} />);
    await user.click(apply);
    expect(onApplyDamage).toHaveBeenLastCalledWith(expect.objectContaining({ dealt: 9 }), false, expect.any(Function));

    await user.keyboard('{Escape}');
    expect(sheetTrigger).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('applies the critical bonus cap and status changes with the current round pool', async () => {
    const user = userEvent.setup();
    const onApplyDamage = vi.fn();
    const defenses = [createDefense({ resistance: 0, protection: 0, block: 0, parry: 7, dodge: 0, bonus: 0 })];
    const { rerender } = render(<DefenseCard defenses={defenses} round={1} staggered onApplyDamage={onApplyDamage} />);
    await user.click(screen.getByRole('button', { name: 'Otwórz rozliczenie trafienia' }));
    await user.click(screen.getByText('Redukcja obrażeń krytycznych'));
    for (const [label, amount] of [
      ['Obrażenia przed redukcją', '10'],
      ['Premia z krytyków wliczona w obrażenia', '2'],
      ['Redukcja krytyków', '3'],
    ])
    {
      const field = screen.getByRole('spinbutton', { name: label });
      await user.clear(field);
      await user.type(field, amount);
    }
    const apply = screen.getByRole('button', { name: 'Rozlicz trafienie' });
    await user.click(apply);
    expect(onApplyDamage).toHaveBeenLastCalledWith(expect.objectContaining({ dealt: 5 }), false, expect.any(Function));

    rerender(<DefenseCard defenses={defenses} round={1} disabledGuards onApplyDamage={onApplyDamage} />);
    await user.click(apply);
    expect(onApplyDamage).toHaveBeenLastCalledWith(expect.objectContaining({ dealt: 10 }), false, expect.any(Function));

    rerender(<DefenseCard defenses={defenses} round={1} onApplyDamage={onApplyDamage} />);
    await user.click(apply);
    expect(onApplyDamage).toHaveBeenLastCalledWith(expect.objectContaining({ dealt: 6 }), false, expect.any(Function));
  });

  it('shares signed adjustments with the calculator and never restores spent armor on reset', async () => {
    const user = userEvent.setup();
    const onApplyDamage = vi.fn();
    const defenses = [createDefense({ resistance: 0, bonus: 0 })];
    const { rerender } = render(<DefenseCard defenses={defenses} round={1} onApplyDamage={onApplyDamage} />);
    const button = (name: string) => screen.getByRole('button', { name });
    const picker = () => screen.getByRole('combobox', { name: /^Redukcja / });

    await user.click(button('Zmniejsz redukcję'));
    expect(picker()).toHaveAccessibleName('Redukcja pełna: 21');
    await user.click(button('Otwórz rozliczenie trafienia'));
    const bonus = screen.getByRole('spinbutton', { name: 'Premia ogólna do redukcji' });
    expect(bonus).toHaveValue(-1);
    await user.selectOptions(screen.getByLabelText('Rodzaj obrażeń'), 'bezpośrednie');
    await user.clear(bonus);
    await user.type(bonus, '2');
    const raw = screen.getByLabelText('Obrażenia przed redukcją');
    await user.clear(raw);
    await user.type(raw, '3');
    await user.click(button('Rozlicz trafienie'));
    expect(onApplyDamage).toHaveBeenLastCalledWith(expect.objectContaining({ reduction: 3, dealt: 0 }), false, expect.any(Function));
    await user.keyboard('{Escape}');
    expect(picker()).toHaveAccessibleName('Redukcja bezpośrednia: 3');
    await user.click(button('Przywróć redukcję z profilu'));
    expect(picker()).toHaveTextContent('1');
    await user.click(button('Zwiększ redukcję'));
    expect(picker()).toHaveTextContent('2');
    await user.click(button('Zmniejsz redukcję'));
    rerender(<DefenseCard defenses={defenses} round={2} onApplyDamage={onApplyDamage} />);
    expect(picker()).toHaveAccessibleName('Redukcja bezpośrednia: 4');
  });

  it('does not present a bypassing hit as direct damage or allow ineffective adjustments', async () => {
    const user = userEvent.setup();
    render(<DefenseCard defenses={[createDefense()]} />);
    await user.click(screen.getByRole('button', { name: 'Otwórz rozliczenie trafienia' }));
    await user.selectOptions(screen.getByLabelText('Rodzaj obrażeń'), 'śmiertelne');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('combobox', { name: /Pominięta redukcja.*śmiertelne/ })).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: 'Zmniejsz redukcję' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Zwiększ redukcję' })).toBeDisabled();
  });

  it('applies manual corrections within the same resistance and reduction limits', async () => {
    const user = userEvent.setup();
    const onApplyDamage = vi.fn();
    const defenses = [createDefense({ resistance: 1, protection: 0, block: 0, parry: 0, dodge: 0, bonus: 0 })];
    render(<DefenseCard defenses={defenses} round={1} onApplyDamage={onApplyDamage} />);

    await user.click(screen.getByRole('button', { name: 'Zwiększ Resistance' }));
    await user.click(screen.getByRole('button', { name: 'Otwórz rozliczenie trafienia' }));
    const raw = screen.getByRole('spinbutton', { name: 'Obrażenia przed redukcją' });
    const bonus = screen.getByRole('spinbutton', { name: 'Premia ogólna do redukcji' });
    await user.clear(raw);
    await user.type(raw, '5');
    await user.clear(bonus);
    await user.type(bonus, '2');

    const apply = screen.getByRole('button', { name: 'Rozlicz trafienie' });
    await user.click(apply);
    expect(onApplyDamage).toHaveBeenLastCalledWith(expect.objectContaining({ dealt: 1 }), false, expect.any(Function));
    for (let source = 1; source < RESISTANCE_SOURCE_LIMIT; source++)
    {
      await user.click(apply);
      expect(onApplyDamage).toHaveBeenLastCalledWith(expect.objectContaining({ dealt: 3 }), false, expect.any(Function));
    }
    await user.click(apply);
    expect(onApplyDamage).toHaveBeenLastCalledWith(expect.objectContaining({ dealt: 5 }), false, expect.any(Function));
    await user.click(screen.getByRole('button', { name: 'Wyzeruj premię do redukcji' }));
    expect(bonus).toHaveValue(0);
  });

  it('shows the saved defense, its stance modifier and the actual incoming-hit spending', async () => {
    const user = userEvent.setup();
    const base = createDefense({ resistance: 2, parry: 3, protection: 0, block: 0, dodge: 0, bonus: 0 });
    const modifier = createDefaultBuffProfile();
    modifier.defense.parry = 2;
    modifier.defense.resistance = 1;
    modifier.defense.bonus = 1;
    render(<DefenseCard
      baseDefenses={[base]}
      defenses={[applyDefenseBuff(base, modifier.defense)]}
      profileSources={[{ profile: modifier, label: 'Postawa Wojmistrza 1', lifetime: 'do zmiany postawy' }]}
      round={1}
    />);

    const infoTrigger = screen.getByRole('button', { name: 'Rozbicie obrony' });
    expect(screen.queryByText('Profil zapisany')).not.toBeInTheDocument();
    infoTrigger.focus();
    await user.keyboard('{Enter}');
    const breakdown = within(screen.getByRole('dialog', { name: 'Rozbicie obrony' }));
    expect(breakdown.getByText('Profil zapisany')).toBeVisible();
    expect(breakdown.getByText(/odporność 2.*parowanie 3/)).toBeVisible();
    expect(breakdown.getByText('Postawa Wojmistrza 1')).toBeVisible();
    expect(breakdown.getByText(/parowanie \+2 · premia ogólna \+1 · odporność \+1/)).toBeVisible();
    await user.keyboard('{Escape}');
    expect(infoTrigger).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Otwórz rozliczenie trafienia' }));
    const raw = screen.getByRole('spinbutton', { name: 'Obrażenia przed redukcją' });
    await user.clear(raw);
    await user.type(raw, '12');
    await user.click(screen.getByRole('button', { name: 'Rozlicz trafienie' }));
    expect(screen.getByRole('status')).toHaveTextContent('Wejściowe 12 − redukcja krytyków 0 − odporność 3 − redukcja 6 (parowanie 5) = 3');
    await user.keyboard('{Escape}');
    await user.click(infoTrigger);
    expect(within(screen.getByRole('dialog', { name: 'Rozbicie obrony' })).getByText('0', { exact: true })).toBeVisible();
  });

  it('renders nothing when there are no defenses', () => {
    const { container } = render(<DefenseCard defenses={[]} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('defense-select')).not.toBeInTheDocument();
  });

  it('hides the defense selector when there is only one defense and shows the description by default', () => {
    render(<DefenseCard defenses={[createDefense()]} />);

    expect(screen.queryByTestId('defense-select')).not.toBeInTheDocument();
    expect(screen.getByText('Steady defensive posture.')).toBeInTheDocument();
    const toggleButton = screen.getByRole('button', { name: 'Hide description' });

    expect(toggleButton).toBeInTheDocument();
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByText('Hide description')).not.toBeInTheDocument();
  });

  it('toggles the selected defense description visibility', async () => {
    const user = userEvent.setup();

    render(<DefenseCard defenses={[createDefense()]} />);

    await user.click(screen.getByRole('button', { name: 'Hide description' }));

    expect(screen.queryByText('Steady defensive posture.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show description' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show description' }));

    expect(screen.getByText('Steady defensive posture.')).toBeInTheDocument();
  });

  it('shows the selector for multiple defenses and resets the description to visible when the selection changes', async () => {
    const user = userEvent.setup();
    const firstDefense = createDefense();
    const secondDefense = createDefense({
      id: 'defense-2',
      name: 'Iron Guard',
      description: 'Heavy armor stance.',
    });

    render(<DefenseCard defenses={[firstDefense, secondDefense]} />);

    expect(screen.getByTestId('defense-select')).toBeInTheDocument();
    expect(selectOneOfSpy.mock.calls[0][0]).toEqual(expect.objectContaining({ disableInfo: true }));

    await user.click(screen.getByRole('button', { name: 'Hide description' }));

    expect(screen.queryByText('Steady defensive posture.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Iron Guard' }));

    expect(screen.getByText('Heavy armor stance.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide description' })).toBeInTheDocument();
  });

  it('hides the description control when the selected defense has no description', () => {
    render(<DefenseCard defenses={[createDefense({ description: '   ' })]} />);

    expect(screen.queryByRole('button', { name: 'Hide description' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show description' })).not.toBeInTheDocument();
  });
});
