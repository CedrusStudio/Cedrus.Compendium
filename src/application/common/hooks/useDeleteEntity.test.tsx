import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createOffsetSearchPerksKey } from '@/persistence/cacheKeys';
import { onError } from '@/common/global/onSaveCallbacks';
import { useDeleteEntity } from './useDeleteEntity';

vi.mock('@/common/global/onSaveCallbacks', () => ({ onError: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

it('keeps a referenced entry in the list and removes it once a later delete succeeds', async () => {
  const queryClient = new QueryClient();
  const onDeleted = vi.fn();
  const cached = [createOffsetSearchPerksKey('sample', 2), [], [], 'scope'];
  queryClient.setQueryData(cached, ['perk']);
  const other = [['spells', 'search'], []];
  queryClient.setQueryData(other, ['unrelated']);
  const rejected = new Error('Wpis jest używany.');
  const client = { delete: vi.fn().mockRejectedValueOnce(rejected).mockResolvedValueOnce(undefined) };
  const { result } = renderHook(() => useDeleteEntity({ client, queryKey: ['perks'], onDeleted }), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    act(() => result.current.deleteEntity('perk'));
    await waitFor(() => expect(onError).toHaveBeenCalledWith(rejected));
    expect(onDeleted).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(cached)).toEqual(['perk']);
    act(() => result.current.deleteEntity('perk'));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith('perk'));
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(cached)).toBeUndefined();
    expect(queryClient.getQueryData(other)).toEqual(['unrelated']);
  } finally {
    spy.mockRestore();
    queryClient.clear();
  }
});

it('reconciles an explicit missing-entry response on retry without accepting a generic 404', async () => {
  const queryClient = new QueryClient();
  const onDeleted = vi.fn();
  const missing = (code: string) => ({ isAxiosError: true, response: { status: 404, data: { code } } });
  const denied = missing('UNKNOWN');
  const client = { delete: vi.fn().mockRejectedValueOnce(denied).mockRejectedValueOnce(missing('CATALOG_ENTRY_MISSING')) };
  const { result } = renderHook(() => useDeleteEntity({ client, queryKey: ['perks'], onDeleted }), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    act(() => result.current.deleteEntity('perk'));
    await waitFor(() => expect(onError).toHaveBeenCalledWith(denied));
    expect(onDeleted).not.toHaveBeenCalled();
    act(() => result.current.deleteEntity('perk'));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith('perk'));
    expect(client.delete).toHaveBeenCalledTimes(2);
  } finally {
    spy.mockRestore();
    queryClient.clear();
  }
});

it('restarts pagination after an uncertain delete without claiming success', async () => {
  const queryClient = new QueryClient();
  const cached = [createOffsetSearchPerksKey('sample', 2), [], [], 'scope'];
  queryClient.setQueryData(cached, ['perk']);
  const onDeleted = vi.fn(), onDeleteUncertain = vi.fn();
  const client = { delete: vi.fn().mockRejectedValue({ isAxiosError: true }) };
  const { result } = renderHook(() => useDeleteEntity({ client, queryKey: ['perks'], onDeleted, onDeleteUncertain }), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    act(() => result.current.deleteEntity('perk'));
    await waitFor(() => expect(onDeleteUncertain).toHaveBeenCalledTimes(1));
    expect(onDeleted).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(cached)).toBeUndefined();
  } finally {
    spy.mockRestore();
    queryClient.clear();
  }
});
