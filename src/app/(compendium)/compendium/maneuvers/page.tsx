import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from '@tanstack/react-query';
import { Suspense } from 'react';
import { createOffsetSearchManeuversKey } from "@/persistence/cacheKeys";
import { searchEntity } from "@/persistence/searchEntity";
import ItemListSkeleton from "@/common/components/skeletons/ItemListSkeleton";
import ManeuversList from "@/application/compendium/maneuvers/ManeuversList";
import { Maneuver } from '@/domain/characters/combat/Maneuver';
import { createManeuverOffsetQuery } from '@/infrastructure/searchQueries/maneuvers/createManeuverOffsetQuery';
import { catalogOffsetSearchKey, getCatalogPageNameSearch, narrowToGroup } from "@/application/compendium/catalogNameSearch";

type ManeuversPageProps = 
{
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default function ManeuversPage(input: ManeuversPageProps)
{
  return (
    <Suspense fallback={<ItemListSkeleton />}>
      <ManeuversContent {...input} />
    </Suspense>
  );
}

async function ManeuversContent(input: ManeuversPageProps)
{
  const searchParams = await input.searchParams;
  const { searchTerm, groupName } = getCatalogPageNameSearch(searchParams);
  const maneuversQuery = createManeuverOffsetQuery(searchTerm);
  narrowToGroup(maneuversQuery, groupName);
  const queryKey = catalogOffsetSearchKey(createOffsetSearchManeuversKey(searchTerm), groupName);

  const queryClient = new QueryClient();
  await queryClient.prefetchQuery<Maneuver[]>
  ({
    queryKey: queryKey,
    queryFn: () => searchEntity<Maneuver>(maneuversQuery),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ManeuversList />
    </HydrationBoundary>
  );
};
