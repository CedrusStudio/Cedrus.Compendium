import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from '@tanstack/react-query';
import { Suspense } from 'react';
import { createOffsetSearchStatesKey } from "@/persistence/cacheKeys";
import { searchEntity } from "@/persistence/searchEntity";
import ItemListSkeleton from "@/common/components/skeletons/ItemListSkeleton";
import { createStateOffsetQuery } from '@/infrastructure/searchQueries/states/createStateOffsetQuery';
import { catalogOffsetSearchKey, getCatalogPageNameSearch, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import StatesList from '@/application/compendium/states/StatesList';
import { Mode } from '@/domain/characters/combat/Mode';

type StatesPageProps = 
{
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default function StatesPage(input: StatesPageProps)
{
  return (
    <Suspense fallback={<ItemListSkeleton />}>
      <StatesContent {...input} />
    </Suspense>
  );
}

async function StatesContent(input: StatesPageProps)
{
  const searchParams = await input.searchParams;
  const { searchTerm, groupName } = getCatalogPageNameSearch(searchParams);
  const statesQuery = createStateOffsetQuery(searchTerm);
  narrowToGroup(statesQuery, groupName);
  const queryKey = catalogOffsetSearchKey(createOffsetSearchStatesKey(searchTerm), groupName);

  const queryClient = new QueryClient();
  await queryClient.prefetchQuery<Mode[]>
  ({
    queryKey: queryKey,
    queryFn: () => searchEntity<Mode>(statesQuery),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <StatesList />
    </HydrationBoundary>
  );
};
