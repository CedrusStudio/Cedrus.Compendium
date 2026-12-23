import type { PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CreateEmptyCharacter } from '@/domain/characters/Character';

const mocks = vi.hoisted(() => ({ getByIds: vi.fn(), searchById: vi.fn(), key: 'key-a' as string | null, isLoaded: true }));
vi.mock('@/infrastructure/clients/charactersClient', () => ({ default: { getByIds: mocks.getByIds } }));
vi.mock('@/infrastructure/clients/searchClient', () => ({ default: { searchById: mocks.searchById } }));
vi.mock('@/common/hooks/useApiKey', () => ({ useApiKey: () => ({ apiKey: mocks.key, isLoaded: mocks.isLoaded }) }));
import { useCharactersByIds } from './useCharactersByIds';

describe('domain character batch consumption', () => {
  it('reuses visible public details without a batch and clears them on an access change', async () => {
    const row = {
      ...CreateEmptyCharacter({ name: 'Public', shortName: 'P', description: '', tags: [] }),
      id: 'public', race: null, powers: [], spells: [], powerSpecifications: [],
      weapons: [], armors: [], shields: [], inventory: [], mounts: [],
      perks: [], maneuvers: [], stances: [], states: [],
      perksIds: [], maneuversIds: [], stancesIds: [], statesIds: [], spellsIds: [],
      weaponsIds: [], armorsIds: [], shieldsIds: [], inventoryIds: [], mountsIds: [], powerSpecificationsIds: [],
    };
    mocks.key = null;
    mocks.isLoaded = true;
    mocks.searchById.mockReset().mockImplementation(async id => id === row.id ? row : null);
    mocks.getByIds.mockReset().mockResolvedValue([]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result, rerender, unmount } = renderHook(() => useCharactersByIds(['public', 'private', 'public']), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect([...result.current.byId.keys()]).toEqual(['public']);
    expect(result.current.byId.get('public')?.membershipSnapshot?.perksIds).toEqual([]);
    expect(mocks.searchById).toHaveBeenCalledTimes(2);
    expect(mocks.searchById).toHaveBeenCalledWith('public', expect.anything(), { apiKey: null, signal: expect.anything() });
    expect(mocks.getByIds).not.toHaveBeenCalled();
    mocks.key = 'key-a';
    rerender();
    expect(result.current.byId.size).toBe(0);
    await waitFor(() => expect(mocks.getByIds).toHaveBeenCalledTimes(1));
    expect(mocks.searchById).toHaveBeenCalledTimes(2);
    unmount();
    client.clear();
  });

  it('retains domain data without applying a second persistence mapping and isolates keys', async () => {
    const character = { ...CreateEmptyCharacter({ name: 'Test', shortName: 'Test', description: 'Test', tags: [] }), id: 'character' };
    mocks.key = 'key-a';
    mocks.isLoaded = false;
    mocks.getByIds.mockReset().mockResolvedValueOnce([character]).mockResolvedValueOnce([]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result, rerender, unmount } = renderHook(() => useCharactersByIds(['character']), { wrapper });
    expect(mocks.getByIds).not.toHaveBeenCalled();
    mocks.isLoaded = true;
    rerender();
    await waitFor(() => expect(result.current.byId.get('character')).toEqual(character));
    mocks.key = 'key-b';
    rerender();
    expect(result.current.byId.has('character')).toBe(false);
    await waitFor(() => expect(mocks.getByIds).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.byId.size).toBe(0);
    unmount();
    client.clear();
  });
});
