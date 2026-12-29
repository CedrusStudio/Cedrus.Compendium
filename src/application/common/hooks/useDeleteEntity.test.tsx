import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { onError } from '@/common/global/onSaveCallbacks';
import { useDeleteEntity } from './useDeleteEntity';

vi.mock('@/common/global/onSaveCallbacks', () => ({ onError: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

it('keeps a referenced entry in the list and removes it once a later delete succeeds', async () => {
  const queryClient = new QueryClient();
  const onDeleted = vi.fn();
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
    act(() => result.current.deleteEntity('perk'));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith('perk'));
    expect(onDeleted).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
    queryClient.clear();
  }
});
