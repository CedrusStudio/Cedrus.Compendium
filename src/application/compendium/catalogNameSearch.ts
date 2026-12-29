import { getSearchQuery, searchParamKey } from "@/common/global/httpUtils";
import { anyOfValues, type SearchEntityPayload } from "@/common/global/SearchPayloads";
import { catalogCharacterScopeKey } from "./characterOwnership";

export const groupParamKey = "group";

export function catalogNameSearch(search: string | null | undefined, group: string | null | undefined) {
  const searchTerm = search ?? "";
  return { searchTerm, groupName: searchTerm && group === "1" ? searchTerm : null };
}

export function getCatalogPageNameSearch(params: Parameters<typeof getSearchQuery>[0]) {
  const group = params[groupParamKey];
  return catalogNameSearch(getSearchQuery(params), Array.isArray(group) ? group[0] : group);
}

export function changeCatalogNameSearch(text: string, exact: boolean) {
  const url = new URL(window.location.href);
  if (text) url.searchParams.set(searchParamKey, text);
  else url.searchParams.delete(searchParamKey);

  if (text && exact) url.searchParams.set(groupParamKey, "1");
  else url.searchParams.delete(groupParamKey);

  if (url.href !== window.location.href) window.history.pushState(null, "", url);
}

export function narrowToGroup(query: SearchEntityPayload, groupName: string | null) {
  if (groupName !== null) query.search = { ...query.search, name: anyOfValues([groupName]) };
}

export function catalogOffsetSearchKey(
  offsetKey: readonly unknown[],
  groupName: string | null,
  requirementFilters: SearchEntityPayload["requirementFilters"] = [],
  facetFilters: SearchEntityPayload["tagFacetFilters"] = [],
  ownedKey = catalogCharacterScopeKey(),
) {
  // Keep the offset prefix used by catalog deletion when rows on later pages shift.
  return [offsetKey, requirementFilters, facetFilters, ownedKey, ...(groupName === null ? [] : [groupName])];
}
