import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { displayedText } from '@/common/translations';
import type { Power, PowerSpecification, Spell } from '@/domain/characters/combat/Power';
import { createFixedSpellCost } from '@/domain/characters/combat/SpellCost';
import { CombatRoundControls, CombatRoundProvider } from '@/application/characters/combat/CombatRound';
import ManeuversCard from '@/application/characters/combat/ManeuversCard';
import PowerCard from '@/application/characters/combat/power/PowerCard';
import PowerOffenseSelector from '@/application/characters/combat/power/PowerOffenseSelector';
import { renderWithProviders, screen, userEvent, within } from '@/__tests__/utils/testUtils';

const useQueryMock = vi.fn();

vi.mock('@tanstack/react-query', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');

  return {
    ...actual,
    useQuery: (...args: unknown[]) => useQueryMock(...args),
  };
});

vi.mock('@/application/characters/combat/power/PowerRollsCard', () => ({
  __esModule: true,
  default: () => <div>Power rolls</div>,
}));

function createSpell(overrides: Partial<Spell> = {}): Spell
{
  return {
    id: 'spell-1',
    name: 'Arcane Pulse',
    description: 'Spell description',
    grade: 1,
    price: 1,
    tags: [],
    castTime: 'Standardowa',
    cost: createFixedSpellCost(5),
    cooldown: 1,
    ...overrides,
  };
}

function createPower(overrides: Partial<Power> = {}): Power
{
  return {
    id: 'power-1',
    name: 'Storm',
    type: 'moc',
    level: 1,
    bonus: 0,
    essence: 41,
    description: '',
    powerSpecificationId: 'spec-1',
    spells: overrides.spells ?? [createSpell()],
    ...overrides,
  };
}

function createPowerSpecification(overrides: Partial<PowerSpecification> = {}): PowerSpecification
{
  return {
    id: 'spec-1',
    name: 'Storm Spec',
    description: 'Specification description',
    tags: [],
    offenses: overrides.offenses ?? [
      {
        spellOffense: {
          amount: 1,
          grade: 3,
          bonus: 0,
          isPhantom: false,
          critical: { power: 0, range: 0 },
        },
        spellDamage: {
          amount: 0,
          grade: 1,
          bonus: 0,
          isPhantom: false,
        },
        description: 'Tier 1',
        cost: 23,
      },
    ],
    ...overrides,
  };
}

function createPowerOffenses(count: number)
{
  return Array.from({ length: count }, (_value, index) => ({
    spellOffense: {
      amount: 1,
      grade: 3,
      bonus: 0,
      isPhantom: false,
      critical: { power: 0, range: 0 },
    },
    spellDamage: {
      amount: 0,
      grade: 1,
      bonus: 0,
      isPhantom: false,
    },
    description: `Tier ${index + 1}`,
    cost: 20 + index,
  }));
}

function getEssenceSection(): HTMLElement
{
  const essenceSection = screen.getByText(displayedText.essence).parentElement;

  expect(essenceSection).not.toBeNull();

  return essenceSection!;
}

describe('PowerCard', () => {
  beforeEach(() => {
    useQueryMock.mockReset();
  });

  it('uses the spell cost button to reduce essence and append spell usage to progress', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const user = userEvent.setup();

    renderWithProviders(<PowerCard power={createPower()} />);

    const essenceSection = getEssenceSection();
    const useSpellButton = screen.getByRole('button', { name: 'Use Arcane Pulse' });

    expect(screen.getAllByText('Arcane Pulse')).toHaveLength(1);
    expect(essenceSection).toHaveTextContent('41');
    expect(within(useSpellButton).getByText('5')).toBeInTheDocument();
    expect(within(useSpellButton).getByText('1')).toBeInTheDocument();

    await user.click(useSpellButton);

    expect(screen.getAllByText('Arcane Pulse')).toHaveLength(3);
    expect(essenceSection).toHaveTextContent('36');
    expect(useSpellButton).toBeDisabled();
  });

  it('renders więź as the visible power type label for wiez type', () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });

    renderWithProviders(<PowerCard power={createPower({ type: 'wiez' })} />);

    expect(screen.getByText('więź')).toBeInTheDocument();
  });

  it('renders the character-specific power description above the specification summary', () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });

    renderWithProviders(<PowerCard power={createPower({ description: 'Regeneracja 3 / turę\nDodatkowy efekt.' })} />);

    const description = screen.getByText(
      (_content, element) => element?.tagName === 'P' && element.textContent === 'Regeneracja 3 / turę\nDodatkowy efekt.'
    );

    expect(description).toHaveClass('whitespace-pre-wrap');
    expect(description).toHaveClass('break-words');
  });

  it('allows a standard and an instant spell in the same round', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const user = userEvent.setup();

    renderWithProviders(
      <PowerCard
        power={createPower({
          spells: [
            createSpell(),
            createSpell({
              id: 'spell-2',
              name: 'Frost Step',
              castTime: 'Natychmiastowa',
              cost: createFixedSpellCost(7),
              cooldown: 1,
            }),
          ],
        })}
      />
    );

    const essenceSection = getEssenceSection();

    await user.click(screen.getByRole('button', { name: 'Use Arcane Pulse' }));

    expect(screen.getByRole('button', { name: 'Use Frost Step' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Use Frost Step' }));

    expect(essenceSection).toHaveTextContent('29');
    expect(screen.getAllByText('Arcane Pulse')).toHaveLength(3);
    expect(screen.getAllByText('Frost Step')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Use Frost Step' })).toBeDisabled();
  });

  it('shares action costs, history, undo and reset between maneuvers and powers', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const user = userEvent.setup();

    renderWithProviders(
      <CombatRoundProvider>
        <CombatRoundControls />
        <ManeuversCard maneuvers={[{
          id: 'm1',
          name: 'Heavy Sweep',
          castTime: 'Pełnorundowa',
          description: '',
          grade: 1,
          price: 1,
          tags: [],
        }]} />
        <PowerCard power={createPower()} />
        <PowerCard power={createPower({
          id: 'power-2',
          name: 'Frost',
          spells: [createSpell({ id: 'spell-2', name: 'Frost Step' })],
        })} />
      </CombatRoundProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Zacznij walkę' }));
    const maneuver = screen.getByRole('button', { name: 'Use Heavy Sweep' });
    const firstSpell = screen.getByRole('button', { name: 'Use Arcane Pulse' });
    const secondSpell = screen.getByRole('button', { name: 'Use Frost Step' });
    const history = screen.getByRole('region', { name: 'Historia akcji' });

    await user.click(maneuver);
    expect(firstSpell).toBeDisabled();
    expect(secondSpell).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Zakończ turę' }));
    await user.click(screen.getByRole('button', { name: 'Następna runda' }));
    expect(history).toHaveTextContent('Runda 2');
    expect(maneuver).toBeDisabled();
    expect(firstSpell).toBeEnabled();

    await user.click(firstSpell);
    expect(secondSpell).toBeDisabled();
    expect(history).toHaveTextContent('Arcane Pulse (5 es.)');

    await user.click(screen.getByRole('button', { name: 'Cofnij' }));
    expect(history).not.toHaveTextContent('Arcane Pulse');
    expect(secondSpell).toBeEnabled();

    await user.click(secondSpell);
    await user.click(screen.getByRole('button', { name: 'Reset walki' }));
    await user.click(screen.getByRole('button', { name: 'Resetuj' }));
    expect(history).toHaveTextContent('Runda 1');
    expect(history).not.toHaveTextContent('Frost Step');
    expect(maneuver).toBeEnabled();
    expect(firstSpell).toBeEnabled();
  });

  it('keeps the two essence pools independent and restores the prepared balance on fight reset', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const user = userEvent.setup();
    renderWithProviders(
      <CombatRoundProvider powers={[{ id: 'power-1', essence: 41 }, { id: 'ice', essence: 24 }]}>
        <CombatRoundControls />
        <PowerCard power={createPower()} />
        <PowerCard power={createPower({ id: 'ice', name: 'Frost', essence: 24, spells: [] })} />
      </CombatRoundProvider>
    );
    const storm = within(screen.getByRole('group', { name: 'Esencja · Storm' }));
    const frost = within(screen.getByRole('group', { name: 'Esencja · Frost' }));
    const controls = within(screen.getByRole('region', { name: 'Historia akcji' }));
    const roundButton = (name: string) => controls.getByRole('button', { name });
    const amount = storm.getByRole('textbox', { name: 'O ile zmienić esencję' });
    await user.clear(amount);
    await user.type(amount, '15');
    await user.click(storm.getByRole('button', { name: 'Odejmij esencję' }));
    expect(amount).toHaveValue('1');
    expect(storm.getByText('26')).toBeVisible();
    await user.click(roundButton('Zacznij walkę'));
    expect(roundButton('Cofnij')).toBeDisabled();
    await user.click(frost.getByRole('button', { name: 'Dodaj esencję' }));
    expect(frost.getByText('25')).toBeVisible();
    const cast = screen.getByRole('button', { name: 'Use Arcane Pulse' });
    await user.click(cast);
    expect(storm.getByText('21')).toBeVisible();
    await user.click(storm.getByRole('button', { name: 'Przywróć esencję do 41' }));
    expect(storm.getAllByText('41')).toHaveLength(2);
    expect(cast).toBeDisabled();
    await user.click(roundButton('Historia rund'));
    const log = screen.getByRole('dialog', { name: 'Historia rund' });
    expect(log).toHaveTextContent('Esencja · Storm 21 → 41');
    expect(log).toHaveTextContent('Esencja · Frost 24 → 25');
    expect(log).not.toHaveTextContent('41 → 26');
    await user.keyboard('{Escape}');
    await user.click(roundButton('Cofnij'));
    expect(storm.getByText('21')).toBeVisible();
    await user.click(roundButton('Cofnij'));
    expect(storm.getByText('26')).toBeVisible();
    expect(frost.getByText('25')).toBeVisible();
    await user.click(roundButton('Reset walki'));
    await user.click(screen.getByRole('button', { name: 'Resetuj' }));
    expect(frost.getAllByText('24')).toHaveLength(2);
    expect(storm.getByText('26')).toBeVisible();
    await user.click(cast);
    await user.click(roundButton('Zakończ walkę'));
    expect(storm.getByText('21')).toBeVisible();
    await user.click(storm.getByRole('button', { name: 'Dodaj esencję' }));
    await user.click(roundButton('Zacznij walkę'));
    await user.click(screen.getByRole('button', { name: 'Zacznij' }));
    expect(storm.getByText('22')).toBeVisible();
  });

  it('restores the absolute starting essence when a refetch changes the base during combat', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const user = userEvent.setup();
    const card = (power: Power) => (
      <CombatRoundProvider powers={[power]}>
        <CombatRoundControls />
        <PowerCard power={power} />
      </CombatRoundProvider>
    );
    const { rerender } = renderWithProviders(card(createPower()));
    await user.click(screen.getByRole('button', { name: 'Odejmij esencję' }));
    await user.click(screen.getByRole('button', { name: 'Zacznij walkę' }));
    await user.click(screen.getByRole('button', { name: 'Use Arcane Pulse' }));
    rerender(card(createPower({ essence: 50 })));
    await user.click(screen.getByRole('button', { name: 'Reset walki' }));
    await user.click(screen.getByRole('button', { name: 'Resetuj' }));
    expect(getEssenceSection()).toHaveTextContent('40/50');
  });

  it('keeps the round budget after ending the turn and still allows reactions', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const onEndTurn = vi.fn();
    const onNextRound = vi.fn();
    const user = userEvent.setup();

    renderWithProviders(
      <CombatRoundProvider onEndTurn={onEndTurn} onNextRound={onNextRound}>
        <CombatRoundControls />
        <PowerCard power={createPower({
          spells: [
            createSpell(),
            createSpell({ id: 'reaction', name: 'Frost Step', castTime: 'Natychmiastowa' }),
          ],
        })} />
      </CombatRoundProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Zacznij walkę' }));
    const standardSpell = screen.getByRole('button', { name: 'Use Arcane Pulse' });
    const reaction = screen.getByRole('button', { name: 'Use Frost Step' });

    await user.click(screen.getByRole('button', { name: 'Zakończ turę' }));
    expect(onEndTurn).toHaveBeenCalledTimes(1);
    expect(standardSpell).toBeDisabled();
    expect(reaction).toBeEnabled();
    expect(screen.queryByText('Koniec tury')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Historia rund' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Brak wpisów w tej rundzie.');
    await user.keyboard('{Escape}');

    await user.click(reaction);
    expect(reaction).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Historia rund' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Po turze');
    expect(screen.getByRole('dialog')).toHaveTextContent('Frost Step');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Następna runda' }));
    expect(onEndTurn).toHaveBeenCalledTimes(1);
    expect(onNextRound).toHaveBeenCalledTimes(1);
    expect(standardSpell).toBeEnabled();
    expect(reaction).toBeEnabled();
  });

  it('uses the selected power offense button to reduce essence and append power usage to progress', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const user = userEvent.setup();

    renderWithProviders(<PowerCard power={createPower()} />);

    const essenceSection = getEssenceSection();

    expect(screen.queryByText('Storm 1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Use Storm 1' }));

    expect(screen.getAllByText('Storm 1')).toHaveLength(2);
    expect(essenceSection).toHaveTextContent('18');
  });

  it('disables the selected power offense button when there is not enough essence', () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });

    renderWithProviders(<PowerCard power={createPower({ essence: 20 })} />);

    expect(screen.getByRole('button', { name: 'Use Storm 1' })).toBeDisabled();
  });

  it('refunds essence when undo removes the last power offense usage', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const user = userEvent.setup();

    renderWithProviders(<PowerCard power={createPower()} />);

    const essenceSection = getEssenceSection();

    await user.click(screen.getByRole('button', { name: 'Use Storm 1' }));

    expect(screen.getAllByText('Storm 1')).toHaveLength(2);
    expect(essenceSection).toHaveTextContent('18');

    await user.click(screen.getAllByRole('button', { name: 'Undo last power usage' })[0]);

    expect(screen.queryByText('Storm 1')).not.toBeInTheDocument();
    expect(essenceSection).toHaveTextContent('41');
  });

  it('filters spells by local name, cast time, and included tags', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification() });
    const user = userEvent.setup();

    renderWithProviders(
      <PowerCard
        power={createPower({
          spells: [
            createSpell(),
            createSpell({
              id: 'spell-2',
              name: 'Blink Ward',
              castTime: 'Natychmiastowa',
              tags: ['control'],
              cost: createFixedSpellCost(3),
            }),
          ],
        })}
      />
    );

    const searchInput = screen.getByPlaceholderText(displayedText.searchByName);

    await user.type(searchInput, 'Blink');

    expect(screen.getByText('Blink Ward')).toBeInTheDocument();
    expect(screen.queryByText('Arcane Pulse')).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.click(screen.getByRole('button', { name: 'Natychmiastowa' }));
    await user.click(screen.getByRole('combobox', { name: displayedText.selectExistingTag }));
    await user.click(screen.getByRole('option', { name: 'control' }));

    expect(screen.getByText('Blink Ward')).toBeInTheDocument();
    expect(screen.queryByText('Arcane Pulse')).not.toBeInTheDocument();
  });

  it('defaults the selected power offense to the 1-based level plus bonus value', () => {
    useQueryMock.mockReturnValue({
      data: createPowerSpecification({ offenses: createPowerOffenses(15) }),
    });

    renderWithProviders(
      <PowerCard
        power={createPower({
          level: 6,
          bonus: 2,
        })}
      />
    );

    expect(screen.getByText('8 / 15')).toBeInTheDocument();
    expect(screen.queryByText('9 / 15')).not.toBeInTheDocument();
  });

  it('calculates a scaled spell cost from the current power strength', async () => {
    useQueryMock.mockReturnValue({ data: createPowerSpecification({ offenses: createPowerOffenses(15) }) });
    const user = userEvent.setup();

    renderWithProviders(
      <PowerCard
        power={createPower({
          level: 4,
          bonus: 1,
          spells: [createSpell({
            cost: {
              baseCost: 5,
              scalingMode: 'multiply',
              scalingValue: 2,
              rounding: 'floor',
            },
          })],
        })}
      />
    );

    const essenceSection = getEssenceSection();
    let useSpellButton = screen.getByRole('button', { name: 'Use Arcane Pulse' });

    expect(within(useSpellButton).getByText('15')).toBeInTheDocument();

    const selectorControls = screen.getByText('5 / 15').parentElement;

    expect(selectorControls).not.toBeNull();

    const [previousButton] = within(selectorControls!).getAllByRole('button');

    await user.click(previousButton);

    expect(screen.getByText('4 / 15')).toBeInTheDocument();

    useSpellButton = screen.getByRole('button', { name: 'Use Arcane Pulse' });
    expect(within(useSpellButton).getByText('13')).toBeInTheDocument();

    await user.click(useSpellButton);

    expect(essenceSection).toHaveTextContent('28');
  });
});

describe('PowerOffenseSelector', () => {
  it('keeps the cost badge read-only when no interaction props are provided', () => {
    renderWithProviders(
      <PowerOffenseSelector
        powerSpecification={createPowerSpecification()}
        selectedIndex={0}
        onSelectIndex={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /Use/i })).not.toBeInTheDocument();
  });
});
