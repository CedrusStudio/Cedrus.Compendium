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
import ListHeader from "@/common/components/lists/ListHeader";
import PerkableAddSheet from "@/application/common/PerkableAddSheet";
import RequirementFilter from "@/application/common/requirements/RequirementFilter";
import type { RequirementSearchFilter } from "@/common/global/SearchPayloads";
import type { TagFacetFilter } from "@/domain/tags/tagFacets";
import { catalogOffsetSearchKey, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import { useGroupedNameSearch } from "@/application/compendium/useGroupedNameSearch";
import { useGroupedCatalogView } from "@/application/compendium/useGroupedCatalogView";
import GroupedItemsList from "@/common/components/lists/GroupedItemsList";
import { Button } from "@/ui/button";
import { List, Layers } from "lucide-react";
import { narrowToOwned } from '@/application/compendium/characterOwnership';
import { CharacterOwnedFilter, useCharacterOwnedFilter } from '@/application/compendium/character-scope/CharacterOwnedFilter';
import CastTimeFilter from "@/common/components/filters/CastTimeFilter";
import { classifyCatalogManeuver } from "@/application/combat-lab/classifyCatalogManeuver";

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
  const { searchInput, searchTerm, groupName, handleSearchInputChange, handleScopeToGroup } = useGroupedNameSearch();
  const [requirementFilters, setRequirementFilters] = useState<RequirementSearchFilter[]>(EMPTY_ARRAY);
  const [facetFilters, setFacetFilters] = useState<TagFacetFilter[]>(EMPTY_ARRAY);
  const selectedGrade = parseGradeFilterInput(debouncedGradeFilter);

  const [previousScope, setPreviousScope] = useState({ ownedKey, searchTerm, groupName });
  const scopeChanged = previousScope.ownedKey !== ownedKey ||
    previousScope.searchTerm !== searchTerm || previousScope.groupName !== groupName;
  // Reset the accumulated pages before reading results for a new search or character.
  if (scopeChanged) {
    setPreviousScope({ ownedKey, searchTerm, groupName });
    setPageNumber(1);
    setDisplayedManeuvers([]);
    setHasMore(true);
  }

  const queryKey = catalogOffsetSearchKey(
    createOffsetSearchManeuversKey(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedCastTimes, selectedGrade),
    groupName, requirementFilters, facetFilters, ownedKey,
  );
  const { data: searchResults } = useQuery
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
    clearResults();
    setGradeFilter(normalizeGradeFilterInput(e.target.value));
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
  const canLoadMore = hasMore && !!searchResults;
  const loadNextPage = () => setPageNumber(previous => previous + 1);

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
        personalizationContext="maneuvers"
        facetEntity="maneuvers"
        facetFilters={facetFilters}
        handleFacetFiltersChange={handleFacetFiltersChange}
        extraFilters={<><RequirementFilter value={requirementFilters} onChange={handleRequirementFiltersChange} /><CharacterOwnedFilter kind="maneuvers" /></>}
      >
        <CastTimeFilter selectedCastTimes={selectedCastTimes} onSelectedCastTimesChange={handleSelectedCastTimesChange} />
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-xs">
          Załadowane manewry
          <select
            className="h-9 min-w-0 rounded-md border bg-background px-2 text-sm"
            value={loadedFilter}
            onChange={event => setLoadedFilter(event.target.value)}
          >
            <option value="all">Wszystkie</option>
            <option value="stored">Bez zapisanych efektów</option>
            <option value="manual">Wymaga ręcznego rozliczenia</option>
          </select>
        </label>
        <Button
          variant="outline"
          size="icon"
          onClick={toggleViewMode}
          title={isGroupedView ? "Switch to flat view" : "Switch to grouped view"}
        >
          {isGroupedView ? <List className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
        </Button>
        <AddManeuverForm />
      </ListHeader>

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
      {loadedFilter !== "all" && searchResults && (
        <div className="my-4 flex flex-wrap items-center justify-center gap-2">
          {visibleManeuvers.length === 0 && <p role="status">Brak pasujących manewrów w załadowanych rekordach.</p>}
          {canLoadMore && <Button type="button" variant="outline" onClick={loadNextPage}>Wczytaj więcej manewrów</Button>}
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

