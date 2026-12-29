"use client";

import { Form } from "@/ui/form";
import { typedZodResolver } from "@/common/global/validation";
import { useForm } from "react-hook-form";
import { useFormMutation } from "@/infrastructure/hooks/useFormMutation";
import client from "@/infrastructure/clients/maneuversClient";
import searchClient from "@/infrastructure/clients/searchClient";
import { allowedCastTimes, type CastTime } from "@/domain/characters/Castable";
import { Label } from "@/ui/label";
import { InputFormField } from '@/common/components/form/InputFormField';
import { SelectFormField } from '@/common/components/form/SelectFormField';
import { displayedText } from '@/common/translations';
import { AddManeuverWithEffectsDto, addManeuverWithEffectsSchema, ManeuverDto } from "@/persistence/schemas/characters/combat/maneuverSchema";
import { ManeuverEffectsEditableFields } from "@/application/combat-lab/effects-editor/ManeuverEffectsEditableFields";
import { createOffsetSearchManeuversKey } from "@/persistence/cacheKeys";
import { createManeuverOffsetQuery } from "@/infrastructure/searchQueries/maneuvers/createManeuverOffsetQuery";
import ManeuverView from "@/application/compendium/maneuvers/ManeuverView";
import { ulid } from "ulid";
import { CreateDefaultManeuver, Maneuver } from "@/domain/characters/combat/Maneuver";
import { useState, useCallback } from "react";
import { WithScroll } from "@/common/components/WithScroll";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { normalizeGradeFilterInput, parseGradeFilterInput } from "@/common/global/gradeFilter";
import { DEFAULT_PAGE_SIZE } from "@/common/global/pagination";
import { useEntityTags } from '@/common/hooks/useEntityTags';
import CatalogListHeader from "@/application/compendium/CatalogListHeader";
import PerkableAddSheet from "@/application/common/PerkableAddSheet";
import type { RequirementSearchFilter } from "@/common/global/SearchPayloads";
import type { TagFacetFilter } from "@/domain/tags/tagFacets";
import { catalogOffsetSearchKey, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import { useGroupedNameSearch } from "@/application/compendium/useGroupedNameSearch";
import { useGroupedCatalogView } from "@/application/compendium/useGroupedCatalogView";
import GroupedItemsList from "@/common/components/lists/GroupedItemsList";
import { Button } from "@/ui/button";
import { narrowToOwned } from '@/application/compendium/characterOwnership';
import { useCharacterOwnedFilter } from '@/application/compendium/character-scope/CharacterOwnedFilter';
import { classifyCatalogManeuver } from "@/application/combat-lab/classifyCatalogManeuver";

const loadedChoices = {
  all: "Wszystkie",
  stored: "Bez zapisanych efektów",
  manual: "Wymaga ręcznego rozliczenia",
};
const pageSize = DEFAULT_PAGE_SIZE;
const EMPTY_ARRAY: never[] = [];

export default function ManeuversList()
{
  const [gradeFilter, setGradeFilter] = useState("");
  const [debouncedGradeFilter] = useDebounce(gradeFilter, 300);
  const { tags: availableTags, isLoading: tagsLoading } = useEntityTags('maneuvers');
  const [searchTags, setSearchTags] = useState<string[]>(EMPTY_ARRAY);
  const [excludedTags, setExcludedTags] = useState<string[]>(EMPTY_ARRAY);
  const [selectedCastTimes, setSelectedCastTimes] = useState<CastTime[]>(EMPTY_ARRAY);
  const { isGroupedView, toggleViewMode } = useGroupedCatalogView('maneuvers');

  const [displayedManeuvers, setDisplayedManeuvers] = useState<Maneuver[]>(EMPTY_ARRAY);

  const { filter: ownedFilter, key: ownedKey } = useCharacterOwnedFilter('maneuvers');
  const [loadedFilter, setLoadedFilter] = useState("all");
  const [hasMore, setHasMore] = useState(true);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const { searchInput, searchTerm, groupName, onNameChange, handleScopeToGroup } = useGroupedNameSearch();
  const [requirementFilters, setRequirementFilters] = useState<RequirementSearchFilter[]>(EMPTY_ARRAY);
  const [facetFilters, setFacetFilters] = useState<TagFacetFilter[]>(EMPTY_ARRAY);
  const selectedGrade = parseGradeFilterInput(debouncedGradeFilter);

  const [previousScope, setPreviousScope] = useState({ ownedKey, searchTerm, groupName, selectedGrade });
  const scopeChanged = previousScope.ownedKey !== ownedKey ||
    previousScope.searchTerm !== searchTerm || previousScope.groupName !== groupName ||
    previousScope.selectedGrade !== selectedGrade;
  // Invalidate pages when the debounced search changes, including rank.
  if (scopeChanged) {
    setPreviousScope({ ownedKey, searchTerm, groupName, selectedGrade });
    setPageNumber(1);
    setDisplayedManeuvers([]);
    setHasMore(true);
  }

  const queryKey = catalogOffsetSearchKey(
    createOffsetSearchManeuversKey(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedCastTimes, selectedGrade),
    groupName, requirementFilters, facetFilters, ownedKey,
  );
  const { data: searchResults, isPending, isFetching, isError, refetch } = useQuery
  ({
    queryKey,
    queryFn: async () =>
    {
      const maneuversQuery = createManeuverOffsetQuery(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedCastTimes, selectedGrade);
      narrowToOwned(maneuversQuery, ownedFilter);
      narrowToGroup(maneuversQuery, groupName);
      if (requirementFilters.length > 0) maneuversQuery.requirementFilters = requirementFilters;
      if (facetFilters.length > 0) maneuversQuery.tagFacetFilters = facetFilters;
      if (ownedFilter?.values.length === 0) return [];
      return await searchClient.search<Maneuver[]>(maneuversQuery);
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
      setDisplayedManeuvers(ownedResults);
    }
    else
    {
      setDisplayedManeuvers(prev => Array.from(new Map([...prev, ...ownedResults].map(item => [item.id, item])).values()));
    }
  }

  const clearResults = useCallback(() =>
  {
    setDisplayedManeuvers(EMPTY_ARRAY);
    setPageNumber(1);
  }, []);


  const handleGradeFilterChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) =>
  {
    setGradeFilter(normalizeGradeFilterInput(e.target.value));
  }, []);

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

  const handleFacetFiltersChange = useCallback((filters: TagFacetFilter[]) =>
  {
    setFacetFilters(filters);
    clearResults();
  }, [clearResults]);

  const handleSelectedCastTimesChange = useCallback((castTimes: CastTime[]) =>
  {
    setSelectedCastTimes(castTimes);
    clearResults();
  }, [clearResults]);

  const handleDelete = useCallback((id: string) =>
  {
    setPageNumber(1);
    setDisplayedManeuvers(prev => prev.filter(maneuver => maneuver.id !== id));
  }, []);

  const visibleManeuvers = loadedFilter === "all" ? displayedManeuvers : displayedManeuvers.filter(maneuver => {
    if (loadedFilter === "stored") return !maneuver.effects?.length;
    return classifyCatalogManeuver(maneuver).requiresManualResolution;
  });
  const gradePending = gradeFilter !== debouncedGradeFilter;
  const canLoadMore = hasMore && !!searchResults && !gradePending && !isError;
  const loadingPage = gradePending || isFetching || isPending;
  const loadNextPage = () => setPageNumber(previous => previous + 1);

  return (
    <>
      <CatalogListHeader
        kind="maneuvers"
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
        cast={{ selectedCastTimes, onSelectedCastTimesChange: handleSelectedCastTimesChange }}
        selection={{
          label: "Załadowane manewry", choices: loadedChoices, defaultValue: "all",
          value: loadedFilter, onChange: setLoadedFilter,
        }}
      >
        <AddManeuverForm />
      </CatalogListHeader>

      {isGroupedView ? (
        <GroupedItemsList<Maneuver>
          items={visibleManeuvers}
          renderItem={maneuver => <ManeuverView characterScope key={maneuver.id} maneuver={maneuver} onDelete={handleDelete} onDeleteUncertain={() => setPageNumber(1)} />}
          triggerNext={loadNextPage}
          hasMore={loadedFilter === "all" && canLoadMore}
          groupName={groupName}
          onScopeToGroup={handleScopeToGroup}
        />
      ) : (
        <WithScroll<Maneuver>
          parentClassName="flex flex-col gap-2"
          items={visibleManeuvers}
          triggerNext={loadNextPage}
          hasMore={loadedFilter === "all" && canLoadMore}
          renderItem={maneuver => <ManeuverView characterScope key={maneuver.id} maneuver={maneuver} onDelete={handleDelete} onDeleteUncertain={() => setPageNumber(1)} />}
        />
      )}
      {(loadedFilter !== "all" || isError) && (
        <div className="my-4 flex flex-wrap items-center justify-center gap-2">
          {isError ? <p role="alert">{displayedText.error}</p>
            : isPending ? <p role="status">{displayedText.loading}</p>
            : visibleManeuvers.length === 0 && <p role="status">Brak pasujących manewrów w załadowanych rekordach.</p>}
          {(isError || (hasMore && (pageNumber > 1 || searchResults))) && (
            <Button type="button" variant="outline" aria-disabled={loadingPage}
              onClick={() => {
                if (loadingPage) return;
                if (isError) void refetch();
                else loadNextPage();
              }}>
              {isError ? displayedText.compendium_retry : "Wczytaj więcej manewrów"}
            </Button>
          )}
        </div>
      )}
    </>
  );
};

function AddManeuverForm()
{
  const initialValues: AddManeuverWithEffectsDto = CreateDefaultManeuver();

  const form = useForm<AddManeuverWithEffectsDto>
  ({
    resolver: typedZodResolver(addManeuverWithEffectsSchema),
    defaultValues: initialValues,
    mode: "onBlur"
  });

  const { handleSubmit, isPending } = useFormMutation
  (
    async (maneuver: AddManeuverWithEffectsDto) => { await client.add({ ...maneuver, id: ulid() }) },
    {
      invalidateOnSuccess: ['maneuvers'],
      toastPosition: "bottom-left"
    }
  );

  const formId = `add-maneuver-form`;
  
  return (
    <Form {...form}>
      <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
        <PerkableAddSheet isPending={isPending} formId={formId} title={displayedText.addManeuver} entityType="maneuvers">
          <div className="grid grid-cols-2 gap-4">

            <div className="grid auto-rows-min gap-3 px-4">
              <Label className='justify-center capitalize'>{displayedText.cooldown}</Label>
              <InputFormField<ManeuverDto> path='cooldown' numeric optional inputClassName='w-11 h-10 text-center font-medium' />
            </div>

            <div className="flex flex-col items-center gap-3 px-4">
              <Label className='justify-center'><span className='first-letter:uppercase'>{displayedText.castTime}</span></Label>
              <SelectFormField<ManeuverDto> path='castTime' labelText={displayedText.castTime} items={allowedCastTimes} />
            </div>

          </div>

          <ManeuverEffectsEditableFields />

        </PerkableAddSheet>
      </form>
    </Form>
  )
}

