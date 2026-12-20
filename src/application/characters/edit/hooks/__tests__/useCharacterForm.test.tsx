import type { PropsWithChildren } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createTestQueryClient } from '@/__tests__/utils/testUtils';
import { useCharacterForm } from '../useCharacterForm';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/common/global/onSaveCallbacks', () => ({
  onError: vi.fn(),
  onSuccess: (refresh: () => void) => refresh(),
}));

it('accepts one save before the pending button renders and accepts a retry after failure', async () => {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  let rejectSave!: (error: Error) => void;
  const firstSave = new Promise<void>((_, reject) => { rejectSave = reject; });
  const updateFn = vi.fn().mockReturnValueOnce(firstSave).mockResolvedValue(undefined);
  const { result } = renderHook(() => useCharacterForm({
    characterId: 'character-id',
    tab: 'character',
    schema: z.object({ description: z.string() }),
    defaultValues: { description: 'draft' },
    updateFn,
  }), { wrapper });

  const draft = { description: 'draft' };
  await act(async () => {
    result.current.handleSubmit(draft);
    result.current.handleSubmit(draft);
  });
  expect(updateFn).toHaveBeenCalledExactlyOnceWith('character-id', draft);
  await waitFor(() => expect(result.current.isPending).toBe(true));
  await act(async () => { rejectSave(new Error('Rejected write')); });
  await waitFor(() => expect(result.current.isPending).toBe(false));

  act(() => result.current.handleSubmit(draft));
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(updateFn).toHaveBeenCalledTimes(2);
});
