"use client";

/**
 * Load stance/state rank families from the shared library for the Combat Lab
 * picker. The sheet can suggest an owned rank. The simulation requires an
 * explicit selection, independent of active sheet profiles. Records
 * of the same name across grades are grouped into `ModeFamily` (variants keyed
 * by grade) so a starting grade can be picked and rank-ups can swap variants.
 */

import { useQuery } from "@tanstack/react-query";
import searchClient from "@/infrastructure/clients/searchClient";
import { SearchQueryBuilder } from "@/infrastructure/searchQueries/SearchQueryBuilder";
import { emptyUlid } from "@/common/global/pagination";
import { useApiKey } from "@/common/hooks/useApiKey";
import type { Mode } from "@/domain/characters/combat/Mode";
import { groupModeFamilies, type ModeFamily } from "@/domain/combat-lab/effects/ModeDefinition";

export type ModeKind = "stance" | "state";

/** Fetch complete families. A single page can end in the middle of a rank ladder. */
export async function fetchModes(kind: ModeKind, search: string): Promise<Mode[]>
{
  const modes: Mode[] = [];
  const pageSize = 200;
  let cursor: string = emptyUlid;
  for (;;)
  {
    const query = SearchQueryBuilder.for(kind)
      .searchFilter("name", search || undefined)
      .sort("id", "asc")
      .cursorPagination(cursor, pageSize)
      .build();
    const page = await searchClient.search<Mode[]>(query);
    modes.push(...page);
    if (page.length < pageSize) return modes;
    const next = page.at(-1)?.id;
    if (!next || next <= cursor) throw new Error("Nie udało się odczytać kolejnej strony rang.");
    cursor = next;
  }
}

export function useModeFamilies(kind: ModeKind, search: string): { families: ModeFamily[]; isLoading: boolean }
{
  const { apiKey } = useApiKey();

  const { data, isLoading } = useQuery<Mode[]>({
    queryKey: ["combat-lab", "mode-families", kind, search, apiKey],
    queryFn: () => fetchModes(kind, search),
    staleTime: 5_000,
  });

  return { families: groupModeFamilies(data ?? [], kind), isLoading };
}
