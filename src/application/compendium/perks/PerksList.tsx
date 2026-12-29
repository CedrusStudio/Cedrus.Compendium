"use client";

import { Form } from "@/ui/form";
import { typedZodResolver } from "@/common/global/validation";
import { useForm } from "react-hook-form";
import { useFormMutation } from "@/infrastructure/hooks/useFormMutation";
import client from "@/infrastructure/clients/perksClient";
import searchClient from "@/infrastructure/clients/searchClient";
import { AddPerkDto, addPerkSchema } from "@/persistence/schemas/characters/perkSchema";
import { createOffsetSearchPerksKey } from "@/persistence/cacheKeys";
import { createPerkOffsetQuery } from "@/infrastructure/searchQueries/perks/createPerkOffsetQuery";
import PerkView from "@/application/compendium/perks/PerkView";
import { ulid } from "ulid";
import { CreateDefaultPerk, Perk } from "@/domain/characters/Perk";
import { useState, useCallback } from "react";
import { WithScroll } from "@/common/components/WithScroll";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { normalizeGradeFilterInput, parseGradeFilterInput } from "@/common/global/gradeFilter";
import { DEFAULT_PAGE_SIZE } from "@/common/global/pagination";
import { useEntityTags } from '@/common/hooks/useEntityTags';
import type { TagFacetFilter } from '@/domain/tags/tagFacets';
import CatalogListHeader from "@/application/compendium/CatalogListHeader";
import PerkableAddSheet from "@/application/common/PerkableAddSheet";
import type { RequirementSearchFilter } from "@/common/global/SearchPayloads";
import { displayedText } from "@/common/translations";
import { catalogOffsetSearchKey, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import { useGroupedNameSearch } from "@/application/compendium/useGroupedNameSearch";
import { useGroupedCatalogView } from "@/application/compendium/useGroupedCatalogView";
import GroupedItemsList from "@/common/components/lists/GroupedItemsList";
import { Button } from "@/ui/button";
import { narrowToOwned } from '@/application/compendium/characterOwnership';
import { useCharacterOwnedFilter } from '@/application/compendium/character-scope/CharacterOwnedFilter';

const pageSize = DEFAULT_PAGE_SIZE;
const EMPTY_ARRAY: never[] = [];

export default function PerksList()
{
  const [gradeFilter, setGradeFilter] = useState("");
  const [debouncedGradeFilter] = useDebounce(gradeFilter, 300);
  const { tags: availableTags, isLoading: tagsLoading } = useEntityTags('perks');
  const [searchTags, setSearchTags] = useState<string[]>(EMPTY_ARRAY);
  const [excludedTags, setExcludedTags] = useState<string[]>(EMPTY_ARRAY);
  const [facetFilters, setFacetFilters] = useState<TagFacetFilter[]>(EMPTY_ARRAY);
  const { isGroupedView, toggleViewMode } = useGroupedCatalogView('perks');

  const [displayedPerks, setDisplayedPerks] = useState<Perk[]>(EMPTY_ARRAY);

  const { filter: ownedFilter, key: ownedKey } = useCharacterOwnedFilter('perks');
  const [hasMore, setHasMore] = useState(true);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const { searchInput, searchTerm, groupName, onNameChange, handleScopeToGroup } = useGroupedNameSearch();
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
    setDisplayedPerks([]);
    setHasMore(true);
  }

  const queryKey = catalogOffsetSearchKey(
    createOffsetSearchPerksKey(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedGrade),
    groupName, requirementFilters, facetFilters, ownedKey,
  );
  const { data: searchResults, isError, isFetching, isPending, refetch } = useQuery
  ({
    queryKey,
    queryFn: async () =>
    {
      const perksQuery = createPerkOffsetQuery(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedGrade);
      narrowToOwned(perksQuery, ownedFilter);
      narrowToGroup(perksQuery, groupName);
      if (requirementFilters.length > 0) perksQuery.requirementFilters = requirementFilters;
      if (facetFilters.length > 0) perksQuery.tagFacetFilters = facetFilters;

      if (ownedFilter?.values.length === 0) return [];
      return await searchClient.search<Perk[]>(perksQuery);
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
      setDisplayedPerks(ownedResults);
    }
    else
    {
      setDisplayedPerks(prev => Array.from(new Map([...prev, ...ownedResults].map(item => [item.id, item])).values()));
    }
  }

  const clearResults = useCallback(() =>
  {
    setDisplayedPerks(EMPTY_ARRAY);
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
    setDisplayedPerks(prev => prev.filter(perk => perk.id !== id));
  }, []);

  return (
    <>
      <CatalogListHeader
        kind="perks"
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
        <AddPerkForm />
      </CatalogListHeader>

      {isGroupedView ? (
        <GroupedItemsList<Perk>
          items={displayedPerks}
          renderItem={perk => <PerkView characterScope key={perk.id} perk={perk} onDelete={handleDelete} onDeleteUncertain={() => setPageNumber(1)} />}
          triggerNext={() => {
            setPageNumber(prev => prev + 1);
          }}
          hasMore={hasMore && !!searchResults && !isError}
          groupName={groupName}
          onScopeToGroup={handleScopeToGroup}
        />
      ) : (
        <WithScroll<Perk>
          parentClassName="flex flex-col gap-2"
          items={displayedPerks}
          triggerNext={() => 
          {
            setPageNumber(prev => prev + 1);
          }}
          hasMore={hasMore && !!searchResults && !isError}
          renderItem={perk => <PerkView characterScope key={perk.id} perk={perk} onDelete={handleDelete} onDeleteUncertain={() => setPageNumber(1)} />}
        />
      )}
      {isPending && (
        <p role="status" className="px-2 py-4 text-center">{displayedText.loading}</p>
      )}
      {isError && (
        <div className="flex flex-wrap items-center justify-center gap-2 px-2 py-4">
          <p role="alert">{displayedText.error}</p>
          <Button type="button" variant="outline" disabled={isFetching} onClick={() => void refetch()}>
            {displayedText.compendium_retry}
          </Button>
        </div>
      )}
      {!isPending && !isError && ownedFilter?.values.length !== 0 && searchResults?.length === 0 && displayedPerks.length === 0 && (
        <p role="status" className="px-2 py-4 text-center">{displayedText.notFound}</p>
      )}
    </>
  );
};

function AddPerkForm()
{
  const initialValues: AddPerkDto = CreateDefaultPerk();

  const form = useForm<AddPerkDto>
  ({
    resolver: typedZodResolver(addPerkSchema),
    defaultValues: initialValues,
    mode: "onBlur"
  });

  const { handleSubmit, isPending } = useFormMutation
  (
    async (perk: AddPerkDto) => { await client.add({ ...perk, id: ulid() }) },
    {
      invalidateOnSuccess: ['perks'],
      toastPosition: "bottom-left"
    }
  );

  const formId = `add-perk-form`;
  
  return (
    <Form {...form}>
      <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
        <PerkableAddSheet isPending={isPending} formId={formId} title={displayedText.addPerk} entityType="perks" />
      </form>
    </Form>
  )
}
