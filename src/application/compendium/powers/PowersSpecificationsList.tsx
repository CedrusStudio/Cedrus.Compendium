"use client";

import { Form } from "@/ui/form";
import { typedZodResolver } from "@/common/global/validation";
import { useForm } from "react-hook-form";
import { useFormMutation } from "@/infrastructure/hooks/useFormMutation";
import client from "@/infrastructure/clients/powerSpecificationsClient";
import searchClient from "@/infrastructure/clients/searchClient";
import { displayedText } from '@/common/translations';
import { AddPowerSpecificationDto, addPowerSpecificationSchema } from "@/persistence/schemas/characters/combat/powerSchema";
import { createKeysetSearchPowerSpecificationsKey } from "@/persistence/cacheKeys";
import { ulid } from "ulid";
import { CreateDefaultPowerSpecification, PowerSpecification } from "@/domain/characters/combat/Power";
import { useState, useCallback } from "react";
import { WithScroll } from "@/common/components/WithScroll";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { DEFAULT_PAGE_SIZE, emptyUlid } from "@/common/global/pagination";
import { useEntityTags } from '@/common/hooks/useEntityTags';
import type { TagFacetFilter } from '@/domain/tags/tagFacets';
import CatalogListHeader from "@/application/compendium/CatalogListHeader";
import { createPowerSpecificationKeysetQuery } from "@/infrastructure/searchQueries/powers/createPowerSpecificationKeysetQuery";
import PowersSpecificationView from "@/application/compendium/powers/PowerSpecificationView";
import PowerSpecificationEditableFields from "@/application/common/combat/PowerSpecificationEditableFields";
import { narrowToOwned } from '@/application/compendium/characterOwnership';
import { useCharacterOwnedFilter } from '@/application/compendium/character-scope/CharacterOwnedFilter';
import AddSheet from "@/common/components/sheets/AddSheet";

const pageSize = DEFAULT_PAGE_SIZE;
const EMPTY_ARRAY: never[] = [];

export default function PowersSpecificationList()
{
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearchTerm] = useDebounce(searchInput, 300);
  const { tags: availableTags, isLoading: tagsLoading } = useEntityTags('powerSpecifications');
  const [searchTags, setSearchTags] = useState<string[]>(EMPTY_ARRAY);
  const [excludedTags, setExcludedTags] = useState<string[]>(EMPTY_ARRAY);
  const [facetFilters, setFacetFilters] = useState<TagFacetFilter[]>(EMPTY_ARRAY);

  const [displayedPowerSpecifications, setDisplayedPowerSpecifications] = useState<PowerSpecification[]>(EMPTY_ARRAY);

  const { filter: ownedFilter, key: ownedKey } = useCharacterOwnedFilter('powerSpecifications');
  const [hasMore, setHasMore] = useState(true);
  const [cursor, setCursor] = useState<string>(emptyUlid);
  
  const [previousScope, setPreviousScope] = useState({ ownedKey, debouncedSearchTerm });
  // Adjust during render so a cached page from the old scope cannot be appended.
  if (previousScope.ownedKey !== ownedKey || previousScope.debouncedSearchTerm !== debouncedSearchTerm) {
    setPreviousScope({ ownedKey, debouncedSearchTerm });
    setCursor(emptyUlid);
    setDisplayedPowerSpecifications([]);
    setHasMore(true);
  }

  const queryKey = [...[...createKeysetSearchPowerSpecificationsKey(debouncedSearchTerm, cursor, searchTags, pageSize, excludedTags), facetFilters], ownedKey];
  const { data: searchResults } = useQuery
  ({ 
    queryKey, 
    queryFn: async () => 
    {
      const powerSpecificationsQuery = createPowerSpecificationKeysetQuery(debouncedSearchTerm, cursor, searchTags, pageSize, excludedTags);
      narrowToOwned(powerSpecificationsQuery, ownedFilter);
      if (facetFilters.length > 0) powerSpecificationsQuery.tagFacetFilters = facetFilters;

      if (ownedFilter?.values.length === 0) return [];
      return await searchClient.search<PowerSpecification[]>(powerSpecificationsQuery);
    },
    staleTime: 5_000
  });

  const [previousPage, setPreviousPage] = useState<{ cursor: typeof cursor; searchResults: typeof searchResults; ownedKey: typeof ownedKey } | null>(null);
  if (searchResults && (!previousPage || previousPage.cursor !== cursor || previousPage.searchResults !== searchResults || previousPage.ownedKey !== ownedKey))
  {
    setPreviousPage({ cursor, searchResults, ownedKey });
    setHasMore(searchResults.length === pageSize);
    const ownedResults = searchResults;
    if (cursor === emptyUlid)
    {
      setDisplayedPowerSpecifications(ownedResults);
    }
    else
    {
      setDisplayedPowerSpecifications(prev => {
        if (ownedResults.length === 0) return prev;
        return Array.from(new Map([...prev, ...ownedResults].map(spec => [spec.id, spec])).values());
      });
    }
  }

  const clearResults = useCallback(() =>
  {
    setDisplayedPowerSpecifications(EMPTY_ARRAY);
    setCursor(emptyUlid);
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
    setCursor(emptyUlid);
  }, []);

  const handleDelete = useCallback((id: string) =>
  {
    setDisplayedPowerSpecifications(prev => prev.filter(spec => spec.id !== id));
  }, []);

  return (
    <>
      <CatalogListHeader
        kind="powerSpecifications"
        searchInput={searchInput}
        onNameChange={setSearchInput}
        tags={{
          includedTags: searchTags, onIncludedTagsChange: handleSearchTagsChange,
          excludedTags, onExcludedTagsChange: handleExcludedTagsChange,
          facetFilters, onFacetFiltersChange: handleFacetFiltersChange,
          availableTags, isLoading: tagsLoading,
        }}
      >
        <AddPowerSpecificationForm />
      </CatalogListHeader>

      <WithScroll<PowerSpecification>
        parentClassName="flex flex-col gap-2"
        items={displayedPowerSpecifications}
        triggerNext={() => 
        {
          if (displayedPowerSpecifications.length > 0) setCursor(displayedPowerSpecifications[displayedPowerSpecifications.length - 1].id);
        }}
        hasMore={hasMore}
        renderItem={powerSpecification => <PowersSpecificationView characterScope key={powerSpecification.id} powerSpecification={powerSpecification} onDelete={handleDelete} />}
      />
    </>
  );
};

function AddPowerSpecificationForm()
{
  const initialValues: AddPowerSpecificationDto = CreateDefaultPowerSpecification();

  const form = useForm<AddPowerSpecificationDto>
  ({
    resolver: typedZodResolver(addPowerSpecificationSchema),
    defaultValues: initialValues,
    mode: "onBlur"
  });

  const { handleSubmit, isPending } = useFormMutation
  (
    async (powerSpecification: AddPowerSpecificationDto) => { await client.add({ ...powerSpecification, id: ulid() }) },
    {
      invalidateOnSuccess: ['powerSpecifications'],
      toastPosition: "bottom-left"
    }
  );

  const formId = `add-power-specification-form`;
  
  return (
    <Form {...form}>
      <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
        <PowerSpecificationAddSheet isPending={isPending} formId={formId} />
      </form>
    </Form>
  )
}

type PowerSpecificationAddSheetProps =
{
  isPending: boolean;
  formId: string;
}

function PowerSpecificationAddSheet({ isPending, formId }: PowerSpecificationAddSheetProps)
{
  return (
    <AddSheet isPending={isPending} formId={formId} title={displayedText.addPowerSpecification}>
      <PowerSpecificationEditableFields />
    </AddSheet>
  )
}
