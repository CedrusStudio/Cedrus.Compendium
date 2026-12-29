import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from '@tanstack/react-query';
import { Suspense } from 'react';
import { createOffsetSearchStancesKey } from "@/persistence/cacheKeys";
import { searchEntity } from "@/persistence/searchEntity";
import ItemListSkeleton from "@/common/components/skeletons/ItemListSkeleton";
import { createStanceOffsetQuery } from '@/infrastructure/searchQueries/stances/createStanceOffsetQuery';
import { catalogOffsetSearchKey, getCatalogPageNameSearch, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import StancesList from '@/application/compendium/stances/StancesList';
import { Mode } from '@/domain/characters/combat/Mode';

type StancesPageProps = 
{
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default function StancesPage(input: StancesPageProps)
{
  return (
    <Suspense fallback={<ItemListSkeleton />}>
      <StancesContent {...input} />
    </Suspense>
  );
}

async function StancesContent(input: StancesPageProps)
{
  const searchParams = await input.searchParams;
  const { searchTerm, groupName } = getCatalogPageNameSearch(searchParams);
  const stancesQuery = createStanceOffsetQuery(searchTerm);
  narrowToGroup(stancesQuery, groupName);
  const queryKey = catalogOffsetSearchKey(createOffsetSearchStancesKey(searchTerm), groupName);

  const queryClient = new QueryClient();
  await queryClient.prefetchQuery<Mode[]>
  ({
    queryKey: queryKey,
    queryFn: () => searchEntity<Mode>(stancesQuery),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <StancesList />
    </HydrationBoundary>
  );
};
