import { useSyncExternalStore, type ComponentProps, type PropsWithChildren, type ReactNode } from 'react';
import { SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import type { TagFacetFilter } from '@/domain/tags/tagFacets';
import type { RequirementSearchFilter } from '@/common/global/SearchPayloads';
import type ListHeader from '@/common/components/lists/ListHeader';

export const requirementFilter = { kind: 'text', text: 'trening' } satisfies RequirementSearchFilter;
export const facetFilter = { facetKey: 'role', tags: ['obrona'] } satisfies TagFacetFilter;

function subscribeToHistory(update: () => void) {
  const pushState = window.history.pushState;
  window.history.pushState = (...args) => {
    pushState.apply(window.history, args);
    update();
  };
  window.addEventListener('popstate', update);
  return () => {
    window.history.pushState = pushState;
    window.removeEventListener('popstate', update);
  };
}

export function CatalogSearchParams({ children }: PropsWithChildren) {
  const search = useSyncExternalStore(subscribeToHistory, () => window.location.search);
  return <SearchParamsContext value={new URLSearchParams(search)}>{children}</SearchParamsContext>;
}

export function TagControls({ onIncludedTagsChange, onExcludedTagsChange, onFacetFiltersChange }: {
  onIncludedTagsChange: (tags: string[]) => void;
  onExcludedTagsChange: (tags: string[]) => void;
  onFacetFiltersChange?: (filters: TagFacetFilter[]) => void;
}) {
  return (
    <>
      <button type="button" onClick={() => onIncludedTagsChange(['walka'])}>Include combat</button>
      <button type="button" onClick={() => onExcludedTagsChange(['dystans'])}>Exclude ranged</button>
      <button type="button" onClick={() => onFacetFiltersChange?.([facetFilter])}>Filter defense facet</button>
    </>
  );
}

export function ListControls({
  children, searchInput, handleSearchInputChange, handleGradeFilterChange,
  handleSearchTagsChange, handleExcludedTagsChange, handleFacetFiltersChange, extraFilters,
}: ComponentProps<typeof ListHeader>)
{
  return (
    <div>
      <input aria-label="Search by name" value={searchInput} onChange={handleSearchInputChange} />
      <input aria-label="Filter by grade" onChange={handleGradeFilterChange} />
      <TagControls onIncludedTagsChange={handleSearchTagsChange}
        onExcludedTagsChange={handleExcludedTagsChange} onFacetFiltersChange={handleFacetFiltersChange} />
      {extraFilters}
      {children}
    </div>
  );
}

export function RequirementControl({ onChange }: { onChange: (filters: RequirementSearchFilter[]) => void })
{
  return <button type="button" onClick={() => onChange([requirementFilter])}>Filter training requirement</button>;
}

type TestListProps = {
  items: { id: string }[];
  renderItem: (item: { id: string }, index: number) => ReactNode;
  hasMore?: boolean;
  triggerNext: () => void;
  onScopeToGroup?: (name: string) => void;
};

export function Results({ items, renderItem, hasMore, triggerNext, onScopeToGroup }: TestListProps)
{
  return (
    <div aria-label={onScopeToGroup ? 'Grouped results' : 'Flat results'} role="region">
      {items.map(renderItem)}
      {hasMore && <button type="button" onClick={triggerNext}>Load next page</button>}
      {onScopeToGroup && <button type="button" onClick={() => onScopeToGroup('Zasłona')}>Search this group</button>}
    </div>
  );
}
