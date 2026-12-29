import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Mode } from '@/domain/characters/combat/Mode';
import ModesCard from '@/application/characters/combat/ModesCard';

function createMode(id: string, name: string): Mode
{
  return { id, name, grade: 1, description: `Opis ${name}`, price: 0, tags: [] };
}

describe('ModesCard', () => {
  it('lets the user select an available mode and identifies the options with a profile', () => {
    const onSelectedModeIdChange = vi.fn();

    render(
      <ModesCard
        name="Postawy"
        modes={[createMode('stance-1', 'Wilk'), createMode('stance-2', 'Niedźwiedź')]}
        excluded={['stance-1']}
        linkedModeIds={['stance-2']}
        onSelectedModeIdChange={onSelectedModeIdChange}
      />,
    );

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Postawy' }), { key: 'Enter' });

    expect(screen.getByRole('option', { name: 'Wilk 1' })).toHaveAttribute('aria-disabled', 'true');
    const linkedOption = screen.getByRole('option', { name: 'Niedźwiedź 1' });
    expect(linkedOption).toHaveAccessibleDescription('Ma profil wzmocnień');
    fireEvent.keyDown(linkedOption, { key: 'Enter' });
    expect(onSelectedModeIdChange).toHaveBeenCalledWith('stance-2');
  });

  it('clears the selected mode when the none option is chosen', () => {
    const onSelectedModeIdChange = vi.fn();

    render(
      <ModesCard
        name="Stany"
        modes={[createMode('state-1', 'Ogień')]}
        selectedModeId="state-1"
        onSelectedModeIdChange={onSelectedModeIdChange}
      />,
    );

    const picker = screen.getByRole('combobox', { name: 'Stany' });
    expect(picker).toHaveTextContent('Ogień 1');
    fireEvent.keyDown(picker, { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('option', { name: 'brak' }), { key: 'Enter' });

    expect(onSelectedModeIdChange).toHaveBeenCalledWith(undefined);
  });

  it('shows exactly one action and the current effect status for each profile', () => {
    const onApply = vi.fn();
    const onWithdraw = vi.fn();

    render(
      <ModesCard
        name="Postawy"
        modes={[createMode('stance-1', 'Wilk')]}
        selectedModeId="stance-1"
        linkedProfiles={[
          { id: 'apply', name: 'Wilczy krok', isActive: false, onApply, onWithdraw: vi.fn() },
          { id: 'withdraw', name: 'Wilczy pazur', isActive: true, onApply: vi.fn(), onWithdraw },
        ]}
      />,
    );

    const profiles = within(screen.getByRole('list', { name: 'Profile wzmocnień' }));
    expect(profiles.getByText('Działa')).toBeVisible();
    expect(profiles.getByText('Wyłączony')).toBeVisible();
    expect(profiles.getAllByRole('button')).toHaveLength(2);
    fireEvent.click(profiles.getByRole('button', { name: 'Zastosuj Wilczy krok' }));
    fireEvent.click(profiles.getByRole('button', { name: 'Wycofaj Wilczy pazur' }));

    expect(onApply).toHaveBeenCalledOnce();
    expect(onWithdraw).toHaveBeenCalledOnce();
  });

  it('shows a saved profile as waiting when effects are suspended and locks mutations while saving', () => {
    render(
      <ModesCard
        name="Postawy"
        modes={[createMode('stance-1', 'Wilk')]}
        selectedModeId="stance-1"
        effectsSuspended
        profilesPending
        linkedProfiles={[
          { id: 'active', name: 'Wilczy krok', isActive: true, onApply: vi.fn(), onWithdraw: vi.fn() },
          { id: 'inactive', name: 'Wilczy pazur', isActive: false, onApply: vi.fn(), onWithdraw: vi.fn() },
        ]}
      />,
    );

    expect(screen.getByText('Postawa zawieszona.')).toBeVisible();
    expect(screen.getByText('Oczekuje')).toBeVisible();
    expect(screen.getByText('Wyłączony')).toBeVisible();
    expect(screen.queryByText('Działa')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Zapisywanie profili');
    expect(screen.getByRole('button', { name: 'Wycofaj Wilczy krok' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Zastosuj Wilczy pazur' })).toBeDisabled();
  });
});
