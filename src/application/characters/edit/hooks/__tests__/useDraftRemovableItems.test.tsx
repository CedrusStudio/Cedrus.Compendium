import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useState, type PropsWithChildren } from 'react';
import { FormProvider, useForm, useFormContext } from 'react-hook-form';
import type { CatalogImports } from '@/persistence/schemas/characters/catalogImports';
import { useDraftRemovableItems } from '../useDraftRemovableItems';

type TestItem =
{
  id: string;
  name: string;
};

function useDraftRemovableItemsHarness(initialItems: TestItem[], catalog?: keyof CatalogImports)
{
  const [items, setItems] = useState<TestItem[]>(initialItems);
  const draftState = useDraftRemovableItems<TestItem>
  ({
    items,
    initialItems,
    catalog,
    isPending: false,
    isSuccess: false,
    append: item => setItems(prev => [...prev, item]),
    remove: index => setItems(prev => prev.filter((_, itemIndex) => itemIndex !== index)),
    cloneItem: item => ({ ...item }),
  });

  return {
    items,
    addLocalItem: (item: TestItem) => setItems(prev => [...prev, item]),
    ...draftState,
  };
}

describe('useDraftRemovableItems', () => {
  it('keeps only catalog origins across multiple powers and removal/undo', () => {
    type Form = { catalogImports?: CatalogImports };
    function Wrapper({ children }: PropsWithChildren) {
      const form = useForm<Form>();
      return <FormProvider {...form}>{children}</FormProvider>;
    }
    const { result } = renderHook(() => ({
      first: useDraftRemovableItemsHarness([], 'spells'),
      second: useDraftRemovableItemsHarness([], 'spells'),
      form: useFormContext<Form>(),
    }), { wrapper: Wrapper });
    act(() => {
      result.current.first.registerImportedItems([{ id: 'a', name: 'A' }]);
      result.current.second.registerImportedItems([{ id: 'b', name: 'B' }]);
      result.current.first.addLocalItem({ id: 'local', name: 'Local' });
    });
    act(() => result.current.first.removeItemById('a'));
    act(() => result.current.first.restoreRemovedItem('a'));
    expect(result.current.form.getValues('catalogImports')).toEqual({ spells: ['a', 'b'] });
  });

  it('marks deleted imported items as removed and restores them with the imported marker intact', () => {
    const { result } = renderHook(() => useDraftRemovableItemsHarness([{ id: 'persisted-1', name: 'Persisted' }]));

    act(() => {
      result.current.registerImportedItems([{ id: 'imported-1', name: 'Imported' }]);
    });

    expect(result.current.items.map(item => item.id)).toEqual(['persisted-1', 'imported-1']);
    expect(result.current.importedIds.has('imported-1')).toBe(true);

    act(() => {
      result.current.removeItemAtIndex(1);
    });

    expect(result.current.items.map(item => item.id)).toEqual(['persisted-1']);
    expect(result.current.removedItemIds).toEqual(['imported-1']);
    expect(result.current.importedIds.has('imported-1')).toBe(true);

    act(() => {
      result.current.restoreRemovedItem('imported-1');
    });

    expect(result.current.items.map(item => item.id)).toEqual(['persisted-1', 'imported-1']);
    expect(result.current.removedItemIds).toEqual([]);
    expect(result.current.importedIds.has('imported-1')).toBe(true);
  });

  it('marks deleted locally added items as removed instead of dropping them permanently', () => {
    const { result } = renderHook(() => useDraftRemovableItemsHarness([{ id: 'persisted-1', name: 'Persisted' }]));

    act(() => {
      result.current.addLocalItem({ id: 'local-1', name: 'Local' });
    });

    expect(result.current.items.map(item => item.id)).toEqual(['persisted-1', 'local-1']);

    act(() => {
      result.current.removeItemAtIndex(1);
    });

    expect(result.current.items.map(item => item.id)).toEqual(['persisted-1']);
    expect(result.current.removedItemIds).toEqual(['local-1']);

    act(() => {
      result.current.restoreRemovedItem('local-1');
    });

    expect(result.current.items.map(item => item.id)).toEqual(['persisted-1', 'local-1']);
    expect(result.current.removedItemIds).toEqual([]);
  });
});