import { useFormContext } from 'react-hook-form';
import type { CatalogImports } from '@/persistence/schemas/characters/catalogImports';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type UseDraftRemovableItemsParams<TItem extends { id: string }> =
{
  catalog?: keyof CatalogImports;
  items: TItem[];
  initialItems: TItem[];
  isPending: boolean;
  isSuccess: boolean;
  append: (item: TItem) => void;
  remove: (index: number) => void;
  cloneItem: (item: TItem) => TItem;
};

export function useDraftRemovableItems<TItem extends { id: string }>
({ catalog, items, initialItems, isPending, isSuccess, append, remove, cloneItem }: UseDraftRemovableItemsParams<TItem>)
{
  const form = useFormContext<{ catalogImports?: CatalogImports }>();
  const [importedIds, setImportedIds] = useState<Set<string>>(new Set());
  const [removedItemsById, setRemovedItemsById] = useState<Map<string, TItem>>(new Map());
  const initialItemIdsRef = useRef(new Set(initialItems.map(item => item.id)));
  const previousIsPendingRef = useRef(isPending);

  useEffect(() =>
  {
    if (previousIsPendingRef.current && !isPending && isSuccess)
    {
      initialItemIdsRef.current = new Set(items.map(item => item.id));
      setImportedIds(new Set());
      setRemovedItemsById(new Map());
    }

    previousIsPendingRef.current = isPending;
  }, [isPending, isSuccess, items]);

  const registerImportedItems = useCallback((importedItems: TItem[]) =>
  {
    if (catalog) {
      // Keep origin across removal/undo and across several powers in the same form.
      const current = form.getValues('catalogImports') ?? {};
      const ids = new Set(current[catalog]);
      importedItems.forEach(item => ids.add(item.id));
      form.setValue('catalogImports', { ...current, [catalog]: [...ids] });
    }
    importedItems.forEach(item => append(cloneItem(item)));

    setImportedIds(prev =>
    {
      const next = new Set(prev);
      importedItems.forEach(item => next.add(item.id));
      return next;
    });
  }, [append, catalog, cloneItem, form]);

  const removeItemAtIndex = useCallback((index: number) =>
  {
    const item = items[index];

    if (!item)
    {
      return;
    }

    setRemovedItemsById(prev =>
    {
      const next = new Map(prev);
      next.set(item.id, cloneItem(item));
      return next;
    });

    remove(index);
  }, [cloneItem, items, remove]);

  const removeItemById = useCallback((itemId: string) =>
  {
    const index = items.findIndex(item => item.id === itemId);

    if (index === -1)
    {
      return;
    }

    removeItemAtIndex(index);
  }, [items, removeItemAtIndex]);

  const restoreRemovedItem = useCallback((itemId: string) =>
  {
    const item = removedItemsById.get(itemId);

    if (!item)
    {
      return;
    }

    append(cloneItem(item));
    setRemovedItemsById(prev =>
    {
      const next = new Map(prev);
      next.delete(itemId);
      return next;
    });
  }, [append, cloneItem, removedItemsById]);

  const removedItems = useMemo(() => Array.from(removedItemsById.values()), [removedItemsById]);
  const removedItemIds = useMemo(() => removedItems.map(item => item.id), [removedItems]);

  return {
    importedIds,
    isRemoved: (itemId: string) => removedItemsById.has(itemId),
    registerImportedItems,
    removedItemIds,
    removedItems,
    removeItemAtIndex,
    removeItemById,
    restoreRemovedItem,
  };
}