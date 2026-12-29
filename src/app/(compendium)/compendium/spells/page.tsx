import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from '@tanstack/react-query';
import { Suspense } from 'react';
import { createOffsetSearchSpellsKey } from "@/persistence/cacheKeys";
import { searchEntity } from "@/persistence/searchEntity";
import ItemListSkeleton from "@/common/components/skeletons/ItemListSkeleton";
import { createSpellOffsetQuery } from '@/infrastructure/searchQueries/spells/createSpellOffsetQuery';
import { catalogOffsetSearchKey, getCatalogPageNameSearch, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import SpellsList from '@/application/compendium/spells/SpellsList';
import { Spell } from '@/domain/characters/combat/Power';

type SpellsPageProps = 
{
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default function SpellsPage(input: SpellsPageProps)
{
  return (
    <Suspense fallback={<ItemListSkeleton />}>
      <SpellsContent {...input} />
    </Suspense>
  );
}

async function SpellsContent(input: SpellsPageProps)
{
  const searchParams = await input.searchParams;
  const { searchTerm, groupName } = getCatalogPageNameSearch(searchParams);
  const spellsQuery = createSpellOffsetQuery(searchTerm);
  narrowToGroup(spellsQuery, groupName);
  const queryKey = catalogOffsetSearchKey(createOffsetSearchSpellsKey(searchTerm), groupName);

  const queryClient = new QueryClient();
  await queryClient.prefetchQuery<Spell[]>
  ({
    queryKey: queryKey,
    queryFn: () => searchEntity<Spell>(spellsQuery),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <SpellsList />
    </HydrationBoundary>
  );
};
