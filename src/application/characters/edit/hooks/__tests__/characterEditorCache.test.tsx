import type { PropsWithChildren } from 'react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AxiosError } from 'axios';
import { createTestQueryClient } from '@/__tests__/utils/testUtils';
import { useOwningCharacters } from '@/application/common/hooks/useOwningCharacters';
import type { OwningCharacter, OwningEntity } from '@/common/global/owningEntity';
import type { CharacterTabs } from '@/common/tabsUtils';
import { API_KEY_CHANGED_EVENT, API_KEY_STORAGE_KEY } from '@/lib/apiKeyStorage';
import { createCharacterByIdKey, createSearchCharactersKey } from '@/persistence/cacheKeys';
import { useCharacterForm } from '../useCharacterForm';

const readOwners = vi.hoisted(() => vi.fn<() => Promise<OwningCharacter[]>>());
vi.mock('@/infrastructure/clients/charactersClient', () => ({ default: { getOwningCharacters: readOwners } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/common/global/onSaveCallbacks', () => ({
  onError: vi.fn(),
  onSuccess: (refresh: () => void) => refresh(),
}));

const owner = { id: 'hero', name: 'Aldara', shortName: 'Al' };

afterEach(() => {
  readOwners.mockReset();
  localStorage.removeItem(API_KEY_STORAGE_KEY);
});

function editor(tab: CharacterTabs, updateFn = async () => {}) {
  const client = createTestQueryClient();
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useCharacterForm({
    characterId: owner.id, tab, updateFn, schema: z.object({}), defaultValues: {},
  }), { wrapper });
  const drawer = (entity: OwningEntity) => renderHook(
    (open: boolean) => useOwningCharacters(entity, 'item', open),
    { wrapper, initialProps: false },
  );
  const save = async () => {
    act(() => result.current.handleSubmit({}));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  };
  return { client, drawer, save, result, wrapper };
}

it.each([
  ['equipment', 'weapons'], ['equipment', 'mounts'], ['combat', 'spells'],
  ['combat', 'powerSpecifications'], ['character', 'perks'],
] as const)('refreshes a closed owner list after saving %s changes to %s', async (tab, entity) => {
  const { client, drawer, save } = editor(tab);
  const card = createCharacterByIdKey(owner.id, null);
  client.setQueryData(card, owner);
  readOwners.mockResolvedValueOnce([owner]).mockResolvedValueOnce([]);
  const view = drawer(entity);
  view.rerender(true);
  await waitFor(() => expect(view.result.current.data).toEqual([owner]));
  view.rerender(false);

  await save();
  expect(client.getQueryState(card)?.isInvalidated).toBe(true);
  expect(readOwners).toHaveBeenCalledTimes(1);
  view.rerender(true);
  expect(view.result.current.data).toBeUndefined();
  await waitFor(() => expect(view.result.current.data).toEqual([]));
  expect(readOwners).toHaveBeenCalledTimes(2);
});

it('discards an initial read that finishes after the save and refreshes the open drawer', async () => {
  const { drawer, save } = editor('equipment');
  let finish!: (owners: OwningCharacter[]) => void;
  readOwners.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce([owner]);
  const view = drawer('inventory');
  view.rerender(true);
  expect(readOwners).toHaveBeenCalledTimes(1);
  await save();
  await act(async () => finish([]));
  await waitFor(() => expect(view.result.current.data).toEqual([owner]));
  expect(readOwners).toHaveBeenCalledTimes(2);
});

it('clears only batches containing the saved character and keeps unrelated owner lists fresh', async () => {
  const { client, save } = editor('statistics');
  const batch = ['combat-lab-characters-by-ids', ['ally', owner.id], ''];
  const other = ['combat-lab-characters-by-ids', ['ally'], ''];
  const owners = ['owning-characters', 'weapons', 'item', null];
  client.setQueryData(batch, [owner]);
  client.setQueryData(other, []);
  client.setQueryData(owners, [owner]);
  await save();
  expect(client.getQueryData(batch)).toBeUndefined();
  expect(client.getQueryData(other)).toEqual([]);
  expect(client.getQueryData(owners)).toEqual([owner]);
});

it('never refreshes a previous key with the credentials selected during a save', async () => {
  localStorage.setItem(API_KEY_STORAGE_KEY, 'first');
  const { client, drawer, save, wrapper } = editor('character', async () => {
    localStorage.setItem(API_KEY_STORAGE_KEY, 'second');
  });
  const card = createCharacterByIdKey(owner.id, 'first');
  const readCard = vi.fn(async () => owner);
  renderHook(() => useQuery({ queryKey: card, queryFn: readCard }), { wrapper });
  readOwners.mockResolvedValue([owner]);
  const view = drawer('weapons');
  view.rerender(true);
  await waitFor(() => expect(view.result.current.data).toEqual([owner]));
  await save();
  expect(readCard).toHaveBeenCalledTimes(1);
  expect(client.getQueryState(card)?.isInvalidated).toBe(true);
  await waitFor(() => expect(view.result.current.data).toBeUndefined());
  expect(readOwners).toHaveBeenCalledTimes(1);
});

it('refreshes current character searches without issuing reads under a different key', async () => {
  localStorage.setItem(API_KEY_STORAGE_KEY, 'active');
  const { wrapper, save } = editor('character');
  const search = (key: string) => [...createSearchCharactersKey('', '', [], 5, [], key), { pageNumber: 1 }];
  const active = vi.fn(async () => [owner]);
  const previous = vi.fn(async () => []);
  const view = renderHook(() => [
    useQuery({ queryKey: search('active'), queryFn: active }),
    useQuery({ queryKey: search('previous'), queryFn: previous }),
  ], { wrapper });
  await waitFor(() => expect(view.result.current.every(result => result.isSuccess)).toBe(true));
  await save();
  await waitFor(() => expect(active).toHaveBeenCalledTimes(2));
  expect(previous).toHaveBeenCalledTimes(1);
});

it.each([
  ['rejected write', new Error('Rejected'), 1],
  ['lost response', new AxiosError('Offline', 'ERR_NETWORK'), 2],
] as const)('handles a %s without resubmitting the draft', async (_, error, reads) => {
  const write = vi.fn().mockRejectedValue(error);
  const { drawer, result } = editor('equipment', write);
  readOwners.mockResolvedValueOnce([owner]).mockResolvedValueOnce([]);
  const view = drawer('armors');
  view.rerender(true);
  await waitFor(() => expect(view.result.current.data).toEqual([owner]));
  act(() => result.current.handleSubmit({}));
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(result.current.isPending).toBe(false));
  await waitFor(() => expect(readOwners).toHaveBeenCalledTimes(reads));
  expect(result.current.isSuccess).toBe(false);
  expect(write).toHaveBeenCalledTimes(1);
});

it('does not send a private owner lookup under the initial public key', async () => {
  localStorage.setItem(API_KEY_STORAGE_KEY, 'player');
  const { client, wrapper } = editor('character');
  readOwners.mockResolvedValue([owner]);
  const view = renderHook(() => useOwningCharacters('shields', 'item', true), { wrapper });
  await waitFor(() => expect(view.result.current.data).toEqual([owner]));
  expect(readOwners).toHaveBeenCalledTimes(1);
  expect(client.getQueryData(['owning-characters', 'shields', 'item', null])).toBeUndefined();
});

it('preserves the newly selected account when an earlier guarded save settles late', async () => {
  localStorage.setItem(API_KEY_STORAGE_KEY, 'first');
  let reject!: (error: Error) => void;
  const pending = new Promise<void>((_, fail) => { reject = fail; });
  const { drawer, result } = editor('equipment', () => pending);
  const secondOwner = { ...owner, id: 'other' };
  let finish!: (owners: OwningCharacter[]) => void;
  let finishEarlierRead!: (owners: OwningCharacter[]) => void;
  readOwners.mockResolvedValueOnce([owner]).mockResolvedValueOnce([secondOwner])
    .mockReturnValueOnce(new Promise(resolve => { finishEarlierRead = resolve; }))
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const view = drawer('inventory');
  view.rerender(true);
  await waitFor(() => expect(view.result.current.data).toEqual([owner]));
  act(() => result.current.handleSubmit({}));
  await waitFor(() => expect(result.current.isPending).toBe(true));
  act(() => {
    localStorage.setItem(API_KEY_STORAGE_KEY, 'second');
    window.dispatchEvent(new Event(API_KEY_CHANGED_EVENT));
  });
  await waitFor(() => expect(view.result.current.data).toEqual([secondOwner]));
  act(() => { void view.result.current.refetch(); });
  expect(readOwners).toHaveBeenCalledTimes(3);
  await act(async () => reject(new Error('Access changed')));
  await waitFor(() => expect(result.current.isPending).toBe(false));
  expect(view.result.current.data).toEqual([secondOwner]);
  expect(readOwners).toHaveBeenCalledTimes(4);
  expect(readOwners).toHaveBeenLastCalledWith('inventory', 'item', { apiKey: 'second', signal: expect.any(AbortSignal) });
  await act(async () => finish([]));
  await waitFor(() => expect(view.result.current.data).toEqual([]));
  await act(async () => finishEarlierRead([secondOwner]));
  expect(view.result.current.data).toEqual([]);
});
