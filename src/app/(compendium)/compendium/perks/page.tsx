import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from '@tanstack/react-query';
import { Suspense } from 'react';
import { createOffsetSearchPerksKey } from "@/persistence/cacheKeys";
import { searchEntity } from "@/persistence/searchEntity";
import ItemListSkeleton from "@/common/components/skeletons/ItemListSkeleton";
import { createPerkOffsetQuery } from '@/infrastructure/searchQueries/perks/createPerkOffsetQuery';
import { catalogOffsetSearchKey, getCatalogPageNameSearch, narrowToGroup } from "@/application/compendium/catalogNameSearch";
import PerksList from '@/application/compendium/perks/PerksList';
import { Perk } from '@/domain/characters/Perk';

type PerksPageProps = 
{
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default function PerksPage(input: PerksPageProps)
{
  return (
    <Suspense fallback={<ItemListSkeleton />}>
      <PerksContent {...input} />
    </Suspense>
  );
}

async function PerksContent(input: PerksPageProps)
{
  const searchParams = await input.searchParams;
  const { searchTerm, groupName } = getCatalogPageNameSearch(searchParams);
  const perksQuery = createPerkOffsetQuery(searchTerm);
  narrowToGroup(perksQuery, groupName);
  const queryKey = catalogOffsetSearchKey(createOffsetSearchPerksKey(searchTerm), groupName);

  const queryClient = new QueryClient();
  await queryClient.prefetchQuery<Perk[]>
  ({
    queryKey: queryKey,
    queryFn: () => searchEntity<Perk>(perksQuery),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PerksList />
    </HydrationBoundary>
  );
};
