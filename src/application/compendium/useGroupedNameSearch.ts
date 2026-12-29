import { useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useDebouncedCallback } from "use-debounce";
import { searchParamKey } from "@/common/global/httpUtils";
import { catalogNameSearch, changeCatalogNameSearch, groupParamKey } from "./catalogNameSearch";

export function useGroupedNameSearch() {
  const params = useSearchParams();
  const urlQuery = params.toString();
  const { searchTerm, groupName } = catalogNameSearch(params.get(searchParamKey), params.get(groupParamKey));
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(null);
  const [previousUrlQuery, setPreviousUrlQuery] = useState(urlQuery);
  if (previousUrlQuery !== urlQuery) {
    setPreviousUrlQuery(urlQuery);
    if (draft && draft.base !== urlQuery) setDraft(null);
  }

  const commit = useDebouncedCallback((text: string, from: string) => {
    if (window.location.href === from) changeCatalogNameSearch(text, false);
  }, 300);

  useEffect(() => {
    const restore = () => {
      commit.cancel();
      // The router can dispatch popstate while restoring a history entry.
      queueMicrotask(() => setDraft(null));
    };
    window.addEventListener("popstate", restore);
    return () => {
      commit.cancel();
      window.removeEventListener("popstate", restore);
    };
  }, [commit]);

  const handleSearchInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value;
    setDraft({ base: new URLSearchParams(window.location.search).toString(), text });
    if (text) commit(text, window.location.href);
    else {
      commit.cancel();
      changeCatalogNameSearch("", false);
    }
  };

  const handleScopeToGroup = (name: string) => {
    commit.cancel();
    setDraft(null);
    changeCatalogNameSearch(name, true);
  };

  return {
    searchInput: draft?.base === urlQuery ? draft.text : searchTerm,
    searchTerm,
    groupName,
    handleSearchInputChange,
    handleScopeToGroup,
  };
}
