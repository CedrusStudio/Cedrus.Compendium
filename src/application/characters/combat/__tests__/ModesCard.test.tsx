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
        linkedProfiles={[{ id: 'bear', modeId: 'stance-2', name: 'Łapa', isActive: false, onApply: vi.fn(), onWithdraw: vi.fn() }]}
        onSelectedModeIdChange={onSelectedModeIdChange}
      />,
    );

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Postawy' }), { key: 'Enter' });

    expect(screen.getByRole('option', { name: 'Wilk 1' })).toHaveAttribute('aria-disabled', 'true');
    const linkedOption = screen.getByRole('option', { name: 'Niedźwiedź 1' });
    expect(linkedOption).toHaveAccessibleDescription('Ma profil wzmocnień');
    expect(linkedOption).toHaveTextContent('· profil');
    fireEvent.keyDown(linkedOption, { key: 'Enter' });
    expect(onSelectedModeIdChange).toHaveBeenCalledWith('stance-2');
  });

  it('distinguishes an effective state from a saved one and updates both when switching', () => {
    const active = { isActive: true, onApply: vi.fn(), onWithdraw: vi.fn() };
    render(
      <ModesCard
        name="Stany"
        modes={[createMode('fire', 'Ogień'), createMode('ice', 'Lód'), createMode('air', 'Wiatr')]}
        linkedProfiles={[
          { ...active, modeId: 'fire', id: 'flame', name: 'Płomień' },
          { ...active, modeId: 'ice', id: 'frost', name: 'Mróz' },
        ]}
      />,
    );
    const open = () => fireEvent.keyDown(screen.getByRole('combobox', { name: 'Stany' }), { key: 'Enter' });
    const option = (name: string) => screen.getByRole('option', { name });
    open();
    expect(option('Wiatr 1')).not.toHaveAttribute('aria-description');
    expect(option('Ogień 1')).toHaveAccessibleDescription('Profil oczekuje');
    fireEvent.keyDown(option('Ogień 1'), { key: 'Enter' });
    expect(screen.getByText('Płomień')).toBeVisible();
    expect(screen.queryByText('Mróz')).not.toBeInTheDocument();
    open();
    expect(option('Ogień 1')).toHaveAccessibleDescription('Profil działa');
    expect(option('Lód 1')).toHaveAccessibleDescription('Profil oczekuje');
    fireEvent.keyDown(option('Lód 1'), { key: 'Enter' });
    open();
    expect(option('Ogień 1')).toHaveAccessibleDescription('Profil oczekuje');
    expect(option('Lód 1')).toHaveAccessibleDescription('Profil działa');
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
          { id: 'apply', modeId: 'stance-1', name: 'Wilczy krok', isActive: false, onApply, onWithdraw: vi.fn() },
          { id: 'withdraw', modeId: 'stance-1', name: 'Wilczy pazur', isActive: true, onApply: vi.fn(), onWithdraw },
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
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Postawy' }), { key: 'Enter' });
    expect(screen.getByRole('option', { name: 'Wilk 1' })).toHaveTextContent('Profil działa');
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
          { id: 'active', modeId: 'stance-1', name: 'Wilczy krok', isActive: true, onApply: vi.fn(), onWithdraw: vi.fn() },
          { id: 'inactive', modeId: 'stance-1', name: 'Wilczy pazur', isActive: false, onApply: vi.fn(), onWithdraw: vi.fn() },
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
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Postawy' }), { key: 'Enter' });
    expect(screen.getByRole('option', { name: 'Wilk 1' })).toHaveAccessibleDescription('Profil oczekuje');
  });
});
