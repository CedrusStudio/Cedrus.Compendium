import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from '@/__tests__/utils/testUtils';

import { CatalogSearchParams, facetFilter, requirementFilter } from '@/__tests__/fixtures/compendiumList';
import searchClient from '@/infrastructure/clients/searchClient';

import { DEFAULT_PAGE_SIZE } from '@/common/global/pagination';
import type { OwnedFilter } from '@/application/compendium/characterOwnership';
import { CreateDefaultManeuver, type Maneuver } from '@/domain/characters/combat/Maneuver';
import { bestiaryDescription, bestiaryRanks } from '@/domain/combat-lab/engine/bestiaryRules';
import { duelRanks } from '@/domain/combat-lab/engine/duelRules';

const ownership = vi.hoisted(() => ({ filter: null as OwnedFilter | null, key: '' }));

vi.mock('@/application/compendium/character-scope/CharacterOwnedFilter', () => ({
  CharacterOwnedFilter: () => null,
  useCharacterOwnedFilter: () => ownership,
}));

vi.mock('@/application/common/requirements/RequirementFilter', async importOriginal => ({
  ...await importOriginal<typeof import('@/application/common/requirements/RequirementFilter')>(),
  default: (await import('@/__tests__/fixtures/compendiumList')).RequirementControl,
}));

vi.mock('@/infrastructure/clients/maneuversClient', () => ({
  default: { add: vi.fn(), update: vi.fn(), delete: vi.fn() }
}));

vi.mock('@/infrastructure/clients/searchClient', () => ({
  default: { search: vi.fn().mockResolvedValue([]) }
}));

vi.mock('@/common/hooks/useEntityTags', () => ({
  useEntityTags: () => ({ tags: [], isLoading: false, error: null })
}));

vi.mock('@/infrastructure/hooks/useFormMutation', () => ({
  useFormMutation: () => ({ handleSubmit: vi.fn(), isPending: false })
}));

vi.mock('use-debounce', async importOriginal => ({
  ...await importOriginal<typeof import('use-debounce')>(),
  useDebounce: (value: string) => [value],
}));

vi.mock('@/common/components/WithScroll', async () => ({
  WithScroll: (await import('@/__tests__/fixtures/compendiumList')).Results,
}));

vi.mock('react-hook-form', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-hook-form')>();
  return {
    ...actual,
    useForm: () => ({
      handleSubmit: vi.fn(),
      control: {},
      formState: { errors: {} },
      reset: vi.fn(),
    }),
  };
});

vi.mock('@/ui/form', () => ({
  Form: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/common/components/filters/TagFilterSwitcher', async () => ({
  default: (await import('@/__tests__/fixtures/compendiumList')).TagControls,
}));

vi.mock('@/application/personalization/QuickTagsSection', () => ({
  QuickTagsPanel: () => null,
  QuickTagsToggle: () => null,
}));

vi.mock('@/application/common/PerkableAddSheet', () => ({
  default: () => <div data-testid="add-maneuver-sheet" />
}));

vi.mock('@/common/components/lists/GroupedItemsList', async () => ({
  default: (await import('@/__tests__/fixtures/compendiumList')).Results,
}));

vi.mock('@/application/compendium/maneuvers/ManeuverView', () => ({
  default: ({ maneuver, onDelete }: { maneuver: { id: string; name: string }; onDelete: (id: string) => void }) => (
    <div data-testid={`maneuver-${maneuver.id}`}>
      {maneuver.name}
      <button type="button" onClick={() => onDelete(maneuver.id)}>Remove {maneuver.name}</button>
    </div>
  ),
}));

import ManeuversList from '@/application/compendium/maneuvers/ManeuversList';

function createTestQueryClient()
{
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

describe('ManeuversList', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(searchClient.search).mockResolvedValue([]);
    localStorage.clear();
    window.history.replaceState(null, '', '/compendium/maneuvers');
    ownership.key = '';
    ownership.filter = null;
  });


  it.each(['flat', 'grouped'])('merges overlapping pages in the %s view and resets them on a group search', async (mode) => {
    const { default: searchClient } = await import('@/infrastructure/clients/searchClient');
    const search = vi.mocked(searchClient.search<Maneuver[]>);
    const first = Array.from({ length: DEFAULT_PAGE_SIZE }, (_, i) => ({
      ...CreateDefaultManeuver(), id: 'entry-' + i, name: 'Original entry ' + i,
    }));
    const next = [{ ...first[0], name: 'Updated entry 0' }, { ...first[1], id: 'later-entry', name: 'Next page entry' }];
    const narrowed = [{ ...first[0], id: 'group-entry', name: 'Zasłona' }];
    const nameFilter = mode === 'grouped' ? { anyOf: ['Zasłona'] } : 'Zasłona';
    search.mockImplementation(async query => {
      const name = query?.search?.name;
      if (name === 'Zasłona' || (typeof name === 'object' && name !== null && 'anyOf' in name && name.anyOf.includes('Zasłona'))) return narrowed;
      const pagination = query?.pagination;
      return pagination && 'pageNumber' in pagination && pagination.pageNumber === 2 ? next : first;
    });
    const queryClient = createTestQueryClient();
    render(<QueryClientProvider client={queryClient}><CatalogSearchParams><ManeuversList /></CatalogSearchParams></QueryClientProvider>);
    expect(await screen.findByText('Original entry 0')).toBeVisible();
    if (mode === 'grouped') {
      fireEvent.click(screen.getByTitle('Grupuj według nazwy'));
      expect(localStorage.getItem('maneuvers-grouped-view')).toBe('true');
    }
    const results = within(screen.getByRole('region', { name: mode === 'grouped' ? 'Grouped results' : 'Flat results' }));
    fireEvent.click(results.getByRole('button', { name: 'Load next page' }));
    expect(await results.findByText('Next page entry')).toBeVisible();
    expect(results.getAllByText('Updated entry 0')).toHaveLength(1);
    expect(results.getByText('Original entry 1')).toBeVisible();
    expect(results.queryByText('Original entry 0')).not.toBeInTheDocument();
    expect(results.queryByRole('button', { name: 'Load next page' })).not.toBeInTheDocument();

    fireEvent.click(results.getByRole('button', { name: 'Remove Next page entry' }));
    expect(results.queryByText('Next page entry')).not.toBeInTheDocument();

    if (mode === 'grouped') fireEvent.click(results.getByRole('button', { name: 'Search this group' }));
    else fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Zasłona' } });
    expect(await results.findByText('Zasłona')).toBeVisible();
    expect(results.queryByText('Original entry 1')).not.toBeInTheDocument();
    expect(search).toHaveBeenLastCalledWith(expect.objectContaining({
      pagination: { pageNumber: 1, pageSize: DEFAULT_PAGE_SIZE },
      search: expect.objectContaining({ name: nameFilter }),
    }));
    window.history.back();
    expect(await results.findByText('Original entry 1')).toBeVisible();
    expect(results.queryByText('Updated entry 0')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('');
    window.history.forward();
    expect(await results.findByText('Zasłona')).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveValue('Zasłona');
    if (mode === 'grouped') {
      const calls = search.mock.calls.length;
      fireEvent.click(results.getByRole('button', { name: 'Search this group' }));
      expect(results.getByText('Zasłona')).toBeVisible();
      expect(search).toHaveBeenCalledTimes(calls);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
      expect(await results.findByText('Original entry 1')).toBeVisible();
    }
  });

  it('summarizes each active criterion and clears the panel without losing name or rank', () => {
    window.history.replaceState(null, '', '/compendium/maneuvers?search=Sok');
    render(<QueryClientProvider client={createTestQueryClient()}><CatalogSearchParams><ManeuversList /></CatalogSearchParams></QueryClientProvider>);
    const button = (name: string) => screen.getByRole('button', { name });
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '7' } });
    const toggle = button('Filtry');
    fireEvent.click(toggle);
    for (const name of ['Include combat', 'Exclude ranged', 'Filter defense facet', 'Filter training requirement', 'Natychmiastowa']) {
      fireEvent.click(button(name));
    }
    const loaded = screen.getByRole('combobox', { name: 'Załadowane manewry' });
    fireEvent.change(loaded, { target: { value: 'manual' } });
    fireEvent.click(toggle);
    expect(toggle).toHaveAccessibleName('Filtry (6)');
    expect(loaded).not.toBeVisible();
    expect(screen.getAllByRole('button', { name: /^Usuń filtr / })).toHaveLength(6);
    fireEvent.click(button('Usuń filtr Bez tagu dystans'));
    expect(toggle).toHaveAccessibleName('Filtry (5)');
    expect(button('Usuń filtr walka')).toBeVisible();
    fireEvent.click(button('Wyczyść filtry'));
    expect(toggle).toHaveAccessibleName('Filtry');
    expect(screen.queryByRole('group', { name: 'Aktywne filtry' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Sok');
    expect(screen.getByRole('spinbutton')).toHaveValue(7);
    fireEvent.click(toggle);
    expect(loaded).toHaveValue('all');
    expect(button('Natychmiastowa')).toHaveAttribute('aria-pressed', 'false');
  });

  it('composes the filters and clears displayed results for a character with no owned entries', async () => {
    const { default: searchClient } = await import('@/infrastructure/clients/searchClient');
    const search = vi.mocked(searchClient.search);
    const item = { ...CreateDefaultManeuver(), id: 'owned-entry', name: 'Owned entry' };
    search.mockResolvedValue([item]);
    ownership.filter = { values: [item.id] };
    ownership.key = item.id;
    const queryClient = createTestQueryClient();
    const view = () => <QueryClientProvider client={queryClient}><CatalogSearchParams><ManeuversList /></CatalogSearchParams></QueryClientProvider>;
    const { rerender } = render(view());
    expect(await screen.findByText(item.name)).toBeVisible();

    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filtry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Include combat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Exclude ranged' }));
    fireEvent.click(screen.getByRole('button', { name: 'Filter defense facet' }));
    fireEvent.click(screen.getByRole('button', { name: 'Filter training requirement' }));
    await waitFor(() => expect(search).toHaveBeenLastCalledWith(expect.objectContaining({
      search: expect.objectContaining({ id: { anyOf: [item.id] }, grade: 7, tags: ['walka'] }),
      exclude: { tags: ['dystans'] },
      requirementFilters: [requirementFilter],
      tagFacetFilters: [facetFilter],
    })));

    ownership.filter = { values: [] };
    ownership.key = 'empty-character';
    const callsBeforeScopeChange = search.mock.calls.length;
    rerender(view());
    await waitFor(() => expect(screen.queryByText(item.name)).not.toBeInTheDocument());
    expect(search).toHaveBeenCalledTimes(callsBeforeScopeChange);
  });

  it('filters stored effects independently from Combat Lab coverage', async () => {
    const { default: searchClient } = await import('@/infrastructure/clients/searchClient');
    const base = CreateDefaultManeuver();
    const impaleRank = bestiaryRanks.find(rank => rank.rule === 'impale')!;
    const masterShot = duelRanks.find(rank => rank.rule === 'masterShot')!;
    const jager = duelRanks.find(rank => rank.rule === 'jager' && rank.grade === 1)!;
    const damage = { type: 'damage', damageType: 'zwyczajne', damage: { amount: 0, grade: 0, bonus: 1 } } as const;
    const items: Maneuver[] = [
      { ...base, id: 'unassessed', name: 'Unmapped' },
      { ...base, id: 'supported', name: 'Has effects', effects: [damage] },
      { ...base, id: 'unsupported', name: 'Excluded manually', simulatable: false },
      { ...base, id: 'impale', name: impaleRank.name, grade: impaleRank.grade, castTime: impaleRank.castTime,
        cooldown: impaleRank.cooldown, tags: [...impaleRank.tags], description: bestiaryDescription(impaleRank.name, impaleRank.grade)! },
      { ...base, id: 'claws', name: 'Chwytne Szpony', cooldown: 3, effects: [damage],
        description: 'Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.' },
      { ...base, id: 'rejected', name: impaleRank.name, effects: [damage], description: 'An unreviewed variant' },
      { ...base, ...masterShot, id: 'unreviewed-shot', tags: [...masterShot.tags], description: 'A different description',
        structuredRequirements: [...(masterShot.structuredRequirements ?? [])] },
      { ...base, ...jager, id: 'jager', tags: [...jager.tags], structuredRequirements: [...(jager.structuredRequirements ?? [])],
        simulatable: false, unsupportedReason: jager.historicalReason },
    ];
    vi.mocked(searchClient.search).mockResolvedValue(items);
    render(<QueryClientProvider client={createTestQueryClient()}><CatalogSearchParams><ManeuversList /></CatalogSearchParams></QueryClientProvider>);
    expect(await screen.findByText('Has effects')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Filtry' }));
    const filter = screen.getByRole('combobox', { name: 'Załadowane manewry' });
    const expectVisible = (expected: string[]) => {
      for (const { id } of items) {
        expect(screen.queryByTestId(`maneuver-${id}`) !== null, id).toBe(expected.includes(id));
      }
    };
    fireEvent.change(filter, { target: { value: 'stored' } });
    expectVisible(['unassessed', 'unsupported', 'impale', 'unreviewed-shot', 'jager']);
    fireEvent.change(filter, { target: { value: 'manual' } });
    expectVisible(['unassessed', 'unsupported', 'rejected', 'unreviewed-shot']);
    fireEvent.change(filter, { target: { value: 'all' } });
    expectVisible(items.map(item => item.id));
    expect(searchClient.search).toHaveBeenCalledTimes(1);
  });

  it('retains the filtered page and retries the failed continuation without skipping a page', async () => {
    const first = Array.from({ length: DEFAULT_PAGE_SIZE }, (_, index) => ({
      ...CreateDefaultManeuver(), id: 'm-' + index, name: 'Wpis ' + index,
    }));
    const search = vi.mocked(searchClient.search<Maneuver[]>);
    let fail!: (error: Error) => void;
    search.mockResolvedValueOnce(first)
      .mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }))
      .mockResolvedValueOnce([{ ...first[0], id: 'later', name: 'Dalszy wpis' }]);
    render(<QueryClientProvider client={createTestQueryClient()}><CatalogSearchParams><ManeuversList /></CatalogSearchParams></QueryClientProvider>);
    expect(await screen.findByText('Wpis 0')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Filtry' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Załadowane manewry' }), { target: { value: 'stored' } });
    const more = screen.getByRole('button', { name: 'Wczytaj więcej manewrów' });
    more.focus();
    fireEvent.click(more);
    expect(more).toHaveFocus();
    expect(more).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(more);
    expect(search).toHaveBeenCalledTimes(2);
    fail(new Error('page unavailable'));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByText('Wpis 0')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(await screen.findByText('Dalszy wpis')).toBeVisible();
    expect(screen.getByText('Wpis 0')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(more).not.toBeInTheDocument();
    expect(search.mock.calls.map(([query]) => query?.pagination)).toMatchObject([
      { pageNumber: 1 }, { pageNumber: 2 }, { pageNumber: 2 },
    ]);
  });

  it('sends selected cast times into the maneuver search payload', async () => {
    const { default: searchClient } = await import('@/infrastructure/clients/searchClient');
    const user = userEvent.setup();

    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <CatalogSearchParams><ManeuversList /></CatalogSearchParams>
      </QueryClientProvider>
    );

    await waitFor(() => expect(searchClient.search).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Filtry' }));
    await user.click(screen.getByRole('button', { name: 'Natychmiastowa' }));

    await waitFor(() =>
      expect(searchClient.search).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: expect.objectContaining({
            castTime: { anyOf: ['Natychmiastowa'] },
          }),
        })
      )
    );
  });
});
