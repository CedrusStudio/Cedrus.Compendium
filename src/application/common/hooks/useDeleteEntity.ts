"use client";

import { onError as showDeleteError } from '@/common/global/onSaveCallbacks';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

type UseDeleteEntityConfig = 
{
  client: { delete: (id: string) => Promise<void> };
  queryKey: string[];
  redirectPath?: string;
  onDeleted?: (id: string) => void;
  onOptimisticDelete?: (id: string) => void;
};

export function useDeleteEntity({ client, queryKey, redirectPath, onDeleted, onOptimisticDelete }: UseDeleteEntityConfig)
{
  const queryClient = useQueryClient();
  const router = useRouter();

  const { mutate, isPending } = useMutation
  ({
    mutationFn: async (id: string) => await client.delete(id),
    onMutate: async (id: string) =>
    {
      if (onOptimisticDelete)
      {
        onOptimisticDelete(id);
      }
    },
    onSuccess: (_, id) =>
    {
      onDeleted?.(id);
      queryClient.invalidateQueries({ queryKey });
      if (redirectPath)
      {
        router.push(redirectPath);
      }
    },
    onError: (error) => 
    {
      showDeleteError(error);
      console.error(`Error deleting ${queryKey.join(', ')}:`, error);
      queryClient.invalidateQueries({ queryKey });
    }
  });

  return { deleteEntity: mutate, isPending };
};
