"use client";

import { onError as showDeleteError } from '@/common/global/onSaveCallbacks';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useRouter } from 'next/navigation';

type UseDeleteEntityConfig = 
{
  client: { delete: (id: string) => Promise<void> };
  queryKey: string[];
  redirectPath?: string;
  onDeleted?: (id: string) => void;
  onDeleteUncertain?: () => void;
  onOptimisticDelete?: (id: string) => void;
};

export function useDeleteEntity({ client, queryKey, redirectPath, onDeleted, onDeleteUncertain, onOptimisticDelete }: UseDeleteEntityConfig)
{
  const queryClient = useQueryClient();
  const router = useRouter();

  const { mutate, isPending } = useMutation
  ({
    mutationFn: async (id: string) => {
      try {
        await client.delete(id);
      } catch (error) {
        // A previous response may have been lost. Only the catalog's own 404 confirms absence.
        if (isAxiosError(error) && error.response?.status === 404 &&
            error.response.data?.code === 'CATALOG_ENTRY_MISSING') return;
        throw error;
      }
    },
    onMutate: async (id: string) =>
    {
      if (onOptimisticDelete)
      {
        onOptimisticDelete(id);
      }
    },
    onSuccess: (_, id) =>
    {
      // Offset searches nest their cache key. All later pages shift after a deletion.
      if (!onOptimisticDelete) void queryClient.resetQueries({ queryKey: [queryKey] });
      onDeleted?.(id);
      queryClient.invalidateQueries({ queryKey });
      if (redirectPath)
      {
        router.push(redirectPath);
      }
    },
    onError: (error) => 
    {
      if (!onOptimisticDelete && isAxiosError(error) && (!error.response || error.response.status >= 500)) {
        void queryClient.resetQueries({ queryKey: [queryKey] });
        onDeleteUncertain?.();
      }
      showDeleteError(error);
      console.error(`Error deleting ${queryKey.join(', ')}:`, error);
      queryClient.invalidateQueries({ queryKey });
    }
  });

  return { deleteEntity: mutate, isPending };
};
