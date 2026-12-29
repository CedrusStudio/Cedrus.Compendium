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
import ListHeader from "@/common/components/lists/ListHeader";
import PerkableAddSheet from "@/application/common/PerkableAddSheet";
import RequirementFilter from "@/application/common/requirements/RequirementFilter";
import type { RequirementSearchFilter } from "@/common/global/SearchPayloads";
import { displayedText } from "@/common/translations";
import { narrowToGroup, useGroupedNameSearch } from "@/application/compendium/useGroupedNameSearch";
import GroupedItemsList from "@/common/components/lists/GroupedItemsList";
import { Button } from "@/ui/button";
import { narrowToOwned } from '@/application/compendium/characterOwnership';
import { CharacterOwnedFilter, useCharacterOwnedFilter } from '@/application/compendium/character-scope/CharacterOwnedFilter';
import { List, Layers } from "lucide-react";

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
  const [isGroupedView, setIsGroupedView] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('perks-grouped-view') === 'true';
    }
    return false;
  });

  const [displayedPerks, setDisplayedPerks] = useState<Perk[]>(EMPTY_ARRAY);

  const { filter: ownedFilter, key: ownedKey } = useCharacterOwnedFilter('perks');
  const [hasMore, setHasMore] = useState(true);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const { searchInput, searchTerm, groupName, handleSearchInputChange, handleScopeToGroup } = useGroupedNameSearch(setPageNumber);
  const [requirementFilters, setRequirementFilters] = useState<RequirementSearchFilter[]>(EMPTY_ARRAY);
  const selectedGrade = parseGradeFilterInput(debouncedGradeFilter);

  const [previousOwnedKey, setPreviousOwnedKey] = useState(ownedKey);
  // Adjust during render so a cached page from the old scope cannot be appended.
  if (previousOwnedKey !== ownedKey) {
    setPreviousOwnedKey(ownedKey);
    setPageNumber(1);
    setDisplayedPerks([]);
    setHasMore(true);
  }

  const queryKey = [...[createOffsetSearchPerksKey(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedGrade), requirementFilters, facetFilters], ownedKey, ...(groupName === null ? [] : [groupName])];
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
  if (searchResults && (!previousPage || previousPage.pageNumber !== pageNumber || previousPage.searchResults !== searchResults || previousPage.ownedKey !== ownedKey))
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
    clearResults();
    setGradeFilter(normalizeGradeFilterInput(e.target.value));
  }, [clearResults]);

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

  const toggleViewMode = useCallback(() => {
    setIsGroupedView(prev => {
      const newValue = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('perks-grouped-view', String(newValue));
      }
      return newValue;
    });
  }, []);

  return (
    <>
      <ListHeader
        searchInput={searchInput}
        handleSearchInputChange={handleSearchInputChange}
        gradeFilter={gradeFilter}
        handleGradeFilterChange={handleGradeFilterChange}
        searchTags={searchTags}
        handleSearchTagsChange={handleSearchTagsChange}
        excludedTags={excludedTags}
        handleExcludedTagsChange={handleExcludedTagsChange}
        availableTags={availableTags}
        tagsLoading={tagsLoading}
        personalizationContext="perks"
        facetEntity="perks"
        facetFilters={facetFilters}
        handleFacetFiltersChange={handleFacetFiltersChange}
        extraFilters={<><RequirementFilter value={requirementFilters} onChange={handleRequirementFiltersChange} /><CharacterOwnedFilter kind="perks" /></>}
      >
        <Button
          variant="outline"
          size="icon"
          onClick={toggleViewMode}
          title={isGroupedView ? "Switch to flat view" : "Switch to grouped view"}
        >
          {isGroupedView ? <List className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
        </Button>
        <AddPerkForm />
      </ListHeader>

      {displayedPerks.length > 0 && (isGroupedView ? (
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
      ))}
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