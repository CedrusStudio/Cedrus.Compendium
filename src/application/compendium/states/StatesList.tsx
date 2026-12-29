"use client";

import { Form } from "@/ui/form";
import { typedZodResolver } from "@/common/global/validation";
import { useForm } from "react-hook-form";
import { useFormMutation } from "@/infrastructure/hooks/useFormMutation";
import client from "@/infrastructure/clients/statesClient";
import searchClient from "@/infrastructure/clients/searchClient";
import { displayedText } from '@/common/translations';
import { AddModeDto, addModeSchema } from "@/persistence/schemas/characters/combat/modeSchema";
import { createOffsetSearchStatesKey } from "@/persistence/cacheKeys";
import { createStateOffsetQuery } from "@/infrastructure/searchQueries/states/createStateOffsetQuery";
import StateView from "@/application/compendium/states/StateView";
import { ulid } from "ulid";
import { CreateDefaultState, Mode } from "@/domain/characters/combat/Mode";
import { useState, useCallback } from "react";
import { WithScroll } from "@/common/components/WithScroll";
import { useDebounce } from "use-debounce";
import { normalizeGradeFilterInput, parseGradeFilterInput } from "@/common/global/gradeFilter";
import { DEFAULT_PAGE_SIZE } from "@/common/global/pagination";
import { useQuery } from "@tanstack/react-query";
import { useEntityTags } from "@/common/hooks/useEntityTags";
import type { TagFacetFilter } from '@/domain/tags/tagFacets';
import CatalogListHeader from "@/application/compendium/CatalogListHeader";
import PerkableAddSheet from "@/application/common/PerkableAddSheet";
import type { RequirementSearchFilter } from "@/common/global/SearchPayloads";
import { catalogOffsetSearchKey, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import { useGroupedNameSearch } from "@/application/compendium/useGroupedNameSearch";
import { useGroupedCatalogView } from "@/application/compendium/useGroupedCatalogView";
import GroupedItemsList from "@/common/components/lists/GroupedItemsList";
import { narrowToOwned } from '@/application/compendium/characterOwnership';
import { useCharacterOwnedFilter } from '@/application/compendium/character-scope/CharacterOwnedFilter';

const pageSize = DEFAULT_PAGE_SIZE;
const EMPTY_ARRAY: never[] = [];

export default function StatesList()
{
  const [gradeFilter, setGradeFilter] = useState("");
  const [debouncedGradeFilter] = useDebounce(gradeFilter, 300);
  const { tags: availableTags, isLoading: tagsLoading } = useEntityTags('states');
  const [searchTags, setSearchTags] = useState<string[]>(EMPTY_ARRAY);
  const [excludedTags, setExcludedTags] = useState<string[]>(EMPTY_ARRAY);
  const [facetFilters, setFacetFilters] = useState<TagFacetFilter[]>(EMPTY_ARRAY);
  const { isGroupedView, toggleViewMode } = useGroupedCatalogView('states');

  const [displayedStates, setDisplayedStates] = useState<Mode[]>(EMPTY_ARRAY);

  const { filter: ownedFilter, key: ownedKey } = useCharacterOwnedFilter('states');
  const [hasMore, setHasMore] = useState(true);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const { searchInput, searchTerm, groupName, onNameChange, handleScopeToGroup } = useGroupedNameSearch();
  const visibleStates = displayedStates;
  const [requirementFilters, setRequirementFilters] = useState<RequirementSearchFilter[]>(EMPTY_ARRAY);
  const selectedGrade = parseGradeFilterInput(debouncedGradeFilter);

  const [previousScope, setPreviousScope] = useState({ ownedKey, searchTerm, groupName, selectedGrade });
  const scopeChanged = previousScope.ownedKey !== ownedKey ||
    previousScope.searchTerm !== searchTerm || previousScope.groupName !== groupName ||
    previousScope.selectedGrade !== selectedGrade;
  // Invalidate pages when the debounced search changes, including rank.
  if (scopeChanged) {
    setPreviousScope({ ownedKey, searchTerm, groupName, selectedGrade });
    setPageNumber(1);
    setDisplayedStates([]);
    setHasMore(true);
  }

  const queryKey = catalogOffsetSearchKey(
    createOffsetSearchStatesKey(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedGrade),
    groupName, requirementFilters, facetFilters, ownedKey,
  );
  const { data: searchResults } = useQuery
  ({
    queryKey,
    queryFn: async () =>
    {
      const statesQuery = createStateOffsetQuery(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedGrade);
      narrowToOwned(statesQuery, ownedFilter);
      narrowToGroup(statesQuery, groupName);
      if (requirementFilters.length > 0) statesQuery.requirementFilters = requirementFilters;
      if (facetFilters.length > 0) statesQuery.tagFacetFilters = facetFilters;

      if (ownedFilter?.values.length === 0) return [];
      return await searchClient.search<Mode[]>(statesQuery);
    },
    staleTime: 5_000
  });

  const [previousPage, setPreviousPage] = useState<{ pageNumber: typeof pageNumber; searchResults: typeof searchResults; ownedKey: typeof ownedKey } | null>(null);
  if (scopeChanged) setPreviousPage(null);
  else if (searchResults && (!previousPage || previousPage.pageNumber !== pageNumber || previousPage.searchResults !== searchResults || previousPage.ownedKey !== ownedKey))
  {
    setPreviousPage({ pageNumber, searchResults, ownedKey });
    setHasMore(searchResults.length === pageSize);
    const ownedResults = searchResults;
    if (pageNumber === 1)
    {
      setDisplayedStates(ownedResults);
    }
    else
    {
      setDisplayedStates(prev => Array.from(new Map([...prev, ...ownedResults].map(item => [item.id, item])).values()));
    }
  }

  const clearResults = useCallback(() =>
  {
    setDisplayedStates(EMPTY_ARRAY);
    setPageNumber(1);
  }, []);

  const handleGradeFilterChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) =>
  {
    setGradeFilter(normalizeGradeFilterInput(e.target.value));
  }, []);

  const handleFacetFiltersChange = useCallback((filters: TagFacetFilter[]) =>

  {

    setFacetFilters(filters);

    clearResults();

  }, [clearResults]);




  const handleSearchTagsChange = useCallback((tags: string[]) => 
  {
    setSearchTags(tags);
    clearResults();
  }, [clearResults]);

  const handleExcludedTagsChange = useCallback((tags: string[]) =>
  {
    setExcludedTags(tags);
    clearResults();
  }, [clearResults]);

  const handleRequirementFiltersChange = useCallback((filters: RequirementSearchFilter[]) =>
  {
    setRequirementFilters(filters);
    clearResults();
  }, [clearResults]);

  const handleDelete = useCallback((id: string) =>
  {
    setPageNumber(1);
    setDisplayedStates(prev => prev.filter(state => state.id !== id));
  }, []);

  return (
    <>
      <CatalogListHeader
        kind="states"
        searchInput={searchInput}
        onNameChange={onNameChange}
        ranking={{ gradeFilter, handleGradeFilterChange, isGroupedView, toggleViewMode }}
        tags={{
          includedTags: searchTags, onIncludedTagsChange: handleSearchTagsChange,
          excludedTags, onExcludedTagsChange: handleExcludedTagsChange,
          facetFilters, onFacetFiltersChange: handleFacetFiltersChange,
          availableTags, isLoading: tagsLoading,
        }}
        requirements={{ value: requirementFilters, onChange: handleRequirementFiltersChange }}
      >
        <AddStateForm />
      </CatalogListHeader>

      {isGroupedView ? (
        <GroupedItemsList<Mode>
          items={visibleStates}
          renderItem={state => <StateView characterScope key={state.id} state={state} onDelete={handleDelete} onDeleteUncertain={() => setPageNumber(1)} />}
          triggerNext={() => {
            setPageNumber(prev => prev + 1);
          }}
          hasMore={hasMore && !!searchResults}
          groupName={groupName}
          onScopeToGroup={handleScopeToGroup}
        />
      ) : (
        <WithScroll<Mode>
          parentClassName="flex flex-col gap-2"
          items={visibleStates}
          triggerNext={() =>
          {
            setPageNumber(prev => prev + 1);
          }}
          hasMore={hasMore && !!searchResults}
          renderItem={state => <StateView characterScope key={state.id} state={state} onDelete={handleDelete} onDeleteUncertain={() => setPageNumber(1)} />}
        />
      )}
    </>
  );
};function AddStateForm()
{
  const initialValues: AddModeDto = CreateDefaultState();

  const form = useForm<AddModeDto>
  ({
    resolver: typedZodResolver(addModeSchema),
    defaultValues: initialValues,
    mode: "onBlur"
  });

  const { handleSubmit, isPending } = useFormMutation
  (
    async (state: AddModeDto) => { await client.add({ ...state, id: ulid() }) },
    {
      invalidateOnSuccess: ['states'],
      toastPosition: "bottom-left"
    }
  );

  const formId = `add-state-form`;
  
  return (
    <Form {...form}>
      <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
        <PerkableAddSheet isPending={isPending} formId={formId} title={displayedText.addState} entityType="states" />
      </form>
    </Form>
  )
}
