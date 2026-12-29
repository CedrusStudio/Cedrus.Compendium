"use client";

import { Form } from "@/ui/form";
import { typedZodResolver } from "@/common/global/validation";
import { useForm } from "react-hook-form";
import { useFormMutation } from "@/infrastructure/hooks/useFormMutation";
import client from "@/infrastructure/clients/spellsClient";
import searchClient from "@/infrastructure/clients/searchClient";
import { type CastTime } from "@/domain/characters/Castable";
import { displayedText } from '@/common/translations';
import { AddSpellDto, addSpellSchema } from "@/persistence/schemas/characters/combat/powerSchema";
import { createOffsetSearchSpellsKey } from "@/persistence/cacheKeys";
import { createSpellOffsetQuery } from "@/infrastructure/searchQueries/spells/createSpellOffsetQuery";
import SpellView from "@/application/compendium/spells/SpellView";
import { ulid } from "ulid";
import { CreateDefaultSpell, Spell } from "@/domain/characters/combat/Power";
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
import { catalogOffsetSearchKey, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import { useGroupedNameSearch } from "@/application/compendium/useGroupedNameSearch";
import { useGroupedCatalogView } from "@/application/compendium/useGroupedCatalogView";
import GroupedItemsList from "@/common/components/lists/GroupedItemsList";
import { Button } from "@/ui/button";
import { List, Layers } from "lucide-react";
import CastTimeFilter from "@/common/components/filters/CastTimeFilter";
import { narrowToOwned } from '@/application/compendium/characterOwnership';
import { CharacterOwnedFilter, useCharacterOwnedFilter } from '@/application/compendium/character-scope/CharacterOwnedFilter';
import SpellEditableFields from '@/application/common/combat/SpellEditableFields';

const pageSize = DEFAULT_PAGE_SIZE;

const EMPTY_ARRAY: never[] = [];

export default function SpellsList()
{
  const [gradeFilter, setGradeFilter] = useState("");
  const [debouncedGradeFilter] = useDebounce(gradeFilter, 300);
  const { tags: availableTags, isLoading: tagsLoading } = useEntityTags('spells');
  const [searchTags, setSearchTags] = useState<string[]>(EMPTY_ARRAY);
  const [excludedTags, setExcludedTags] = useState<string[]>(EMPTY_ARRAY);
  const [facetFilters, setFacetFilters] = useState<TagFacetFilter[]>(EMPTY_ARRAY);
  const [selectedCastTimes, setSelectedCastTimes] = useState<CastTime[]>(EMPTY_ARRAY);
  const { isGroupedView, toggleViewMode } = useGroupedCatalogView('spells');

  const [displayedSpells, setDisplayedSpells] = useState<Spell[]>(EMPTY_ARRAY);

  const { filter: ownedFilter, key: ownedKey } = useCharacterOwnedFilter('spells');
  const [hasMore, setHasMore] = useState(true);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const { searchInput, searchTerm, groupName, handleSearchInputChange, handleScopeToGroup } = useGroupedNameSearch();
  const [requirementFilters, setRequirementFilters] = useState<RequirementSearchFilter[]>(EMPTY_ARRAY);
  const selectedGrade = parseGradeFilterInput(debouncedGradeFilter);

  const [previousScope, setPreviousScope] = useState({ ownedKey, searchTerm, groupName });
  const scopeChanged = previousScope.ownedKey !== ownedKey ||
    previousScope.searchTerm !== searchTerm || previousScope.groupName !== groupName;
  // Reset the accumulated pages before reading results for a new search or character.
  if (scopeChanged) {
    setPreviousScope({ ownedKey, searchTerm, groupName });
    setPageNumber(1);
    setDisplayedSpells([]);
    setHasMore(true);
  }

  const queryKey = catalogOffsetSearchKey(
    createOffsetSearchSpellsKey(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedCastTimes, selectedGrade),
    groupName, requirementFilters, facetFilters, ownedKey,
  );
  const { data: searchResults } = useQuery
  ({
    queryKey,
    queryFn: async () =>
    {
      const spellsQuery = createSpellOffsetQuery(searchTerm, pageNumber, searchTags, pageSize, excludedTags, selectedCastTimes, selectedGrade);
      narrowToOwned(spellsQuery, ownedFilter);
      narrowToGroup(spellsQuery, groupName);
      if (requirementFilters.length > 0) spellsQuery.requirementFilters = requirementFilters;
      if (facetFilters.length > 0) spellsQuery.tagFacetFilters = facetFilters;

      if (ownedFilter?.values.length === 0) return [];
      return await searchClient.search<Spell[]>(spellsQuery);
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
      setDisplayedSpells(ownedResults);
    }
    else
    {
      setDisplayedSpells(prev => Array.from(new Map([...prev, ...ownedResults].map(item => [item.id, item])).values()));
    }
  }

  const clearResults = useCallback(() =>
  {
    setDisplayedSpells(EMPTY_ARRAY);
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

  const handleSelectedCastTimesChange = useCallback((castTimes: CastTime[]) =>
  {
    setSelectedCastTimes(castTimes);
    clearResults();
  }, [clearResults]);

  const handleDelete = useCallback((id: string) =>
  {
    setPageNumber(1);
    setDisplayedSpells(prev => prev.filter(spell => spell.id !== id));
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
        personalizationContext="spells"
        facetEntity="spells"
        facetFilters={facetFilters}
        handleFacetFiltersChange={handleFacetFiltersChange}
        extraFilters={<><RequirementFilter value={requirementFilters} onChange={handleRequirementFiltersChange} /><CharacterOwnedFilter kind="spells" /></>}
      >
        <CastTimeFilter selectedCastTimes={selectedCastTimes} onSelectedCastTimesChange={handleSelectedCastTimesChange} />
        <Button
          variant="outline"
          size="icon"
          onClick={toggleViewMode}
          title={isGroupedView ? "Switch to flat view" : "Switch to grouped view"}
        >
          {isGroupedView ? <List className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
        </Button>
        <AddSpellForm />
      </ListHeader>

      {isGroupedView ? (
        <GroupedItemsList<Spell>
          items={displayedSpells}
          renderItem={spell => <SpellView characterScope key={spell.id} spell={spell} onDelete={handleDelete} onDeleteUncertain={() => setPageNumber(1)} />}
          triggerNext={() => {
            setPageNumber(prev => prev + 1);
          }}
          hasMore={hasMore && !!searchResults}
          groupName={groupName}
          onScopeToGroup={handleScopeToGroup}
        />
      ) : (
        <WithScroll<Spell>
          parentClassName="flex flex-col gap-2"
          items={displayedSpells}
          triggerNext={() => 
          {
            setPageNumber(prev => prev + 1);
          }}
          hasMore={hasMore && !!searchResults}
          renderItem={spell => <SpellView characterScope key={spell.id} spell={spell} onDelete={handleDelete} onDeleteUncertain={() => setPageNumber(1)} />}
        />
      )}
    </>
  );
};

function AddSpellForm()
{
  const initialValues: AddSpellDto = CreateDefaultSpell();

  const form = useForm<AddSpellDto>
  ({
    resolver: typedZodResolver(addSpellSchema),
    defaultValues: initialValues,
    mode: "onBlur"
  });

  const { handleSubmit, isPending } = useFormMutation
  (
    async (spell: AddSpellDto) => { await client.add({ ...spell, id: ulid() }) },
    {
      invalidateOnSuccess: ['spells'],
      toastPosition: "bottom-left"
    }
  );

  const formId = `add-spell-form`;
  
  return (
    <Form {...form}>
      <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
        <PerkableAddSheet isPending={isPending} formId={formId} title={displayedText.addSpell} entityType="spells">
          <SpellEditableFields />
        </PerkableAddSheet>
      </form>
    </Form>
  )
}
