import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Character } from '@/domain/characters/Character';
import { useCombatRound } from '@/application/characters/combat/CombatRound';
import { createDefaultStanceModifierProfile, createDefaultStateModifierProfile } from '@/domain/characters/buffs/BuffProfile';
import { CreateEmptyCharacter } from '@/domain/characters/Character';
import { defaultPerk } from '@/domain/characters/Perk';

vi.mock('@/application/characters/combat/CombatVitals', () => ({
  default: ({ character, disabledGuards, onVitalsChange }: {
    character: Character;
    disabledGuards: boolean;
    onVitalsChange: (vitals: { hp: number; barrier: number }) => void;
  }) => (
    <div>
      <button onClick={() => onVitalsChange({ hp: -5, barrier: 0 })}>Do -5 HP</button>
      <button onClick={() => onVitalsChange({ hp: -6, barrier: 0 })}>Do -6 HP</button>
      <button onClick={() => onVitalsChange({ hp: 1, barrier: 0 })}>Ulecz</button>
      <span>{disabledGuards ? 'Obrony zablokowane' : 'Obrony dostępne'}</span>
      <span>Odporność: {character.defenses[0]?.resistance}</span>
    </div>
  ),
}));

vi.mock('@/application/characters/combat/offense/OffenseCard', () => ({
  default: function MockOffenseCard({ staggered }: { staggered: boolean })
  {
    const combat = useCombatRound();
    return (
      <button disabled={!combat.canUse({ kind: "attack" })} onClick={() => combat.useAction({ kind: "attack", label: "Atak" })}>
        {staggered ? 'Atak przy oszołomieniu' : 'Atak'}
      </button>
    );
  },
}));

vi.mock('@/application/characters/combat/ModesCard', () => ({
  default: ({ name, disabled, modes, selectedModeId, onSelectedModeIdChange }: {
    name: string;
    disabled: boolean;
    modes: Character["states"];
    selectedModeId?: string;
    onSelectedModeIdChange?: (id: string | undefined) => void;
  }) => (
    <button disabled={disabled} onClick={() => onSelectedModeIdChange?.(modes.find(mode => mode.id !== selectedModeId)?.id)}>
      {name}
    </button>
  ),
}));

vi.mock('@/application/characters/combat/ManeuversCard', () => ({
  __esModule: true,
  default: () => <div>Maneuvers card</div>,
}));

vi.mock('@/application/characters/combat/power/PowerCard', () => ({
  __esModule: true,
  default: () => <div>Power card</div>,
}));

vi.mock('@/infrastructure/hooks/useFormMutation', () => ({
  useFormMutation: () => ({
    handleSubmit: vi.fn(),
    isPending: false,
  }),
}));

import CombatView from '@/application/characters/combat/CombatView';

function createCharacter(overrides: Partial<Character> = {}): Character
{
  return {
    ...CreateEmptyCharacter({
      name: 'Geralt',
      shortName: 'Ger',
      tags: [],
      description: 'Witcher',
    }),
    powers: [],
    ...overrides,
  };
}

describe('CombatView', () => {
  it('leaves a conflicting dual-tagged stance and requires an explicit new entry', () =>
  {
    const character = createCharacter();
    const stance = { ...defaultPerk, id: "dual", name: "Postawa Wojmistrza", grade: 1,
      description: "Dodaje 1 obrażenie i 1 redukcji.", tags: ["ofensywa", "defensywa"] };
    character.stances = [stance];
    character.states = [{ ...defaultPerk, id: "wir", name: "Wir Walki", grade: 1,
      description: "Zwiększa siłę i budowę o 1, zmniejsza redukcję o 1. Uniemożliwia defensywne postawy." }];
    const profile = { ...createDefaultStanceModifierProfile(), id: "linked", linkedEntityId: stance.id };
    profile.defense.resistance = 3;
    character.stanceModifierProfiles = [profile];
    character.activeStanceModifierProfileIds = [profile.id];
    const initial = character.defenses[0].resistance;
    const change = vi.fn();
    render(<CombatView character={character} onSelectedStanceIdChange={change} />);
    const states = screen.getByRole("button", { name: "Stany" });
    const stances = screen.getByRole("button", { name: "Postawy" });
    expect(screen.getByText(`Odporność: ${initial + 3}`)).toBeVisible();
    fireEvent.click(states);
    expect(change).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByText(/Aktywny stan wyklucza/)).toBeVisible();
    fireEvent.click(stances);
    expect(screen.getByText(`Odporność: ${initial}`)).toBeVisible();
    fireEvent.click(states);
    expect(screen.getByText(`Odporność: ${initial}`)).toBeVisible();
    fireEvent.click(stances);
    expect(screen.getByText(`Odporność: ${initial + 3}`)).toBeVisible();
    expect(character.activeStanceModifierProfileIds).toEqual(["linked"]);
  });

  it('blocks attacks on entering full defense and releases them on exit', () =>
  {
    const character = createCharacter();
    character.stances = [{ ...defaultPerk, id: "full", name: "Postawa Pełna Defensywna", grade: 1,
      description: "Nie można atakować, dodaje 1 redukcji i 2 odporności. Nie może być użyta do odpoczynku." }];
    render(<CombatView character={character} selectedStanceId="full" />);
    const attack = screen.getByRole("button", { name: "Atak" });
    expect(attack).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Postawy" }));
    expect(attack).toBeEnabled();
  });
  it('does not render the maneuvers card when the character has no maneuvers', () => {
    render(<CombatView character={createCharacter({ maneuvers: [] })} />);

    expect(screen.queryByText('Maneuvers card')).not.toBeInTheDocument();
  });

  it('does not render the modes section when the character has no stances and no states', () => {
    render(<CombatView character={createCharacter({ stances: [], states: [] })} />);

    expect(screen.queryByText('Postawy')).not.toBeInTheDocument();
    expect(screen.queryByText('Stany')).not.toBeInTheDocument();
  });

  it('renders only the mode cards that have available entries', () => {
    render(<CombatView character={createCharacter({ states: [] })} />);

    expect(screen.getByText('Postawy')).toBeInTheDocument();
    expect(screen.queryByText('Stany')).not.toBeInTheDocument();

    const modesSection = screen.getByText('Postawy').parentElement;

    expect(modesSection).not.toBeNull();
    expect(modesSection).toHaveClass('flex', 'flex-col', 'gap-3');
    expect(modesSection).not.toHaveClass('lg:grid-cols-2');
  });

  it('uses the split layout only when both stance and state cards are visible', () => {
    render(<CombatView character={createCharacter()} />);

    const modesSection = screen.getByText('Postawy').parentElement;

    expect(screen.getByText('Stany')).toBeInTheDocument();
    expect(modesSection).not.toBeNull();
    expect(modesSection).toHaveClass('lg:grid-cols-2');
  });

  it('suspends stance bonuses without changing the saved profile and locks stance after an action', () => {
    const character = createCharacter();
    const stance = character.stances[0];
    const profile = createDefaultStanceModifierProfile();
    profile.linkedEntityId = stance.id;
    profile.defense.resistance = 3;
    character.stanceModifierProfiles = [profile];
    character.activeStanceModifierProfileIds = [profile.id];
    const baseResistance = character.defenses[0].resistance;

    render(<CombatView character={character} selectedStanceId={stance.id} />);

    expect(screen.getByText(`Odporność: ${baseResistance + 3}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Oszołomienie' }));
    expect(screen.getByText(`Odporność: ${baseResistance}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Postawy' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Atak przy oszołomieniu' })).toBeEnabled();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Oszołomienie' }));
    expect(screen.getByText(`Odporność: ${baseResistance + 3}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Atak' }));
    expect(screen.getByRole('button', { name: 'Postawy' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Następna runda' }));
    expect(screen.getByRole('button', { name: 'Postawy' })).toBeEnabled();
    expect(character.activeStanceModifierProfileIds).toEqual([profile.id]);
  });

  it('locks state selection after acting and switches only the selected state bonuses', () => {
    const character = createCharacter();
    const firstState = character.states[0];
    const secondState = { ...firstState, id: 'second-state' };
    // The global ulid mock returns the same ID for all three fixtures.
    const firstProfile = { ...createDefaultStateModifierProfile(), id: 'first-profile' };
    const sharedProfile = { ...createDefaultStateModifierProfile(), id: 'shared-profile' };
    const secondProfile = { ...createDefaultStateModifierProfile(), id: 'second-profile' };
    firstProfile.linkedEntityId = firstState.id;
    firstProfile.defense.resistance = 3;
    sharedProfile.linkedEntityId = firstState.id;
    sharedProfile.defense.resistance = 2;
    secondProfile.linkedEntityId = secondState.id;
    secondProfile.defense.resistance = 7;

    character.states = [firstState, secondState];
    character.stateModifierProfiles = [firstProfile, sharedProfile, secondProfile];
    character.activeStateModifierProfileIds = character.stateModifierProfiles.map(profile => profile.id);
    character.buffProfiles = [sharedProfile];
    character.activeBuffProfileIds = [sharedProfile.id];
    const baseResistance = character.defenses[0].resistance;

    render(<CombatView character={character} />);

    const states = screen.getByRole('button', { name: 'Stany' });
    expect(screen.getByText(`Odporność: ${baseResistance + 5}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Oszołomienie' }));
    expect(states).toBeEnabled();
    expect(screen.getByText(`Odporność: ${baseResistance + 5}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Atak przy oszołomieniu' }));
    expect(states).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Następna runda' }));
    expect(states).toBeEnabled();
    fireEvent.click(states);
    expect(screen.getByText(`Odporność: ${baseResistance + 9}`)).toBeInTheDocument();
  });

  it('shows Warlord and conditional perk timing without adding their values to saved defenses', () => {
    const character = createCharacter();
    const stance = {
      ...character.stances[0], name: 'Postawa Wojmistrza', grade: 1,
      description: 'Dodaje 1 obrażenie i 1 redukcji.',
    };
    character.stances = [stance];
    character.perks = [
      { ...defaultPerk, id: 'riposte', name: 'Riposta', grade: 1,
        description: 'Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje 1dmg na następną turę przeciw temu przeciwnikowi.' },
      { ...defaultPerk, id: 'steel', name: 'Stalowy Opór', grade: 1,
        description: 'Po wygranym teście siłowym wymuszonym przez przeciwnika dodaje 1 redukcji na najbliższy atak względem tego przeciwnika.' },
    ];

    render(<CombatView character={character} selectedStanceId={stance.id} />);

    expect(screen.getByText('Postawa Wojmistrza 1')).toBeInTheDocument();
    expect(screen.queryByText('Stalowy Opór 1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pasywy' }));
    const panel = screen.getByRole('dialog', { name: 'Pasywy' });
    expect(within(panel).getByText('Riposta 1')).toBeInTheDocument();
    expect(within(panel).getByText('Stalowy Opór 1')).toBeInTheDocument();
    expect(screen.getByText(/w następnej własnej turze/)).toBeInTheDocument();
    expect(screen.getByText(/Zużywa się także przy pudle/)).toBeInTheDocument();
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.getByText(`Odporność: ${character.defenses[0].resistance}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Oszołomienie' }));
    expect(screen.getByText(/Korzyści postawy są zawieszone/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pasywy' }));
    expect(screen.getByText('Riposta 1')).toBeInTheDocument();
  });

  it('groups turn conditions between the mode picker and offense, omitting empty passives', () => {
    render(<CombatView character={createCharacter({ perks: [] })} />);
    const toolbar = screen.getByRole('region', { name: 'Historia akcji' });
    const picker = screen.getByRole('button', { name: 'Postawy' });
    const attack = screen.getByRole('button', { name: 'Atak' });
    expect(picker.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolbar.compareDocumentPosition(attack) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(toolbar).getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Pasywy' })).not.toBeInTheDocument();
  });

  it('clears stun at the end of the player turn and tracks fighting below zero', () => {
    const character = createCharacter();
    character.health.lethalHealth = 5;
    character.health.lethalRounds = 2;
    render(<CombatView character={character} />);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Ogłuszenie' }));
    expect(screen.getByRole('button', { name: 'Atak' })).toBeDisabled();
    expect(screen.getByText('Obrony zablokowane')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Zakończ turę' }));
    expect(screen.getByRole('checkbox', { name: 'Ogłuszenie' })).not.toBeChecked();
    expect(screen.getByText('Obrony dostępne')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Następna runda' }));
    fireEvent.click(screen.getByRole('button', { name: 'Do -5 HP' }));
    expect(screen.getByRole('status')).toHaveTextContent('Pozostałe tury walki: 2');
    fireEvent.click(screen.getByRole('button', { name: 'Następna runda' }));
    expect(screen.getByRole('status')).toHaveTextContent('Pozostałe tury walki: 1');

    fireEvent.click(screen.getByRole('button', { name: 'Ulecz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Do -5 HP' }));
    expect(screen.getByRole('status')).toHaveTextContent('Pozostałe tury walki: 2');
    fireEvent.click(screen.getByRole('button', { name: 'Następna runda' }));
    fireEvent.click(screen.getByRole('button', { name: 'Następna runda' }));
    expect(screen.getByRole('status')).toHaveTextContent('Postać nie może walczyć');
    expect(screen.getByRole('button', { name: 'Atak' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Reset walki' }));
    expect(screen.getByRole('button', { name: 'Atak' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Do -6 HP' }));
    expect(screen.getByRole('status')).toHaveTextContent('Postać nie może walczyć');
  });
});