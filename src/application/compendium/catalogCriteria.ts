import type { ComponentProps } from "react";
import RequirementFilter, { requirementFilterKey, summarize } from "@/application/common/requirements/RequirementFilter";
import type TagFilterSwitcher from "@/common/components/filters/TagFilterSwitcher";
import type CastTimeFilter from "@/common/components/filters/CastTimeFilter";
import { useTagFacets } from "@/common/hooks/useTagFacets";
import type { CharacterOwnedKind } from "./characterOwnership";

export type CatalogFilters = {
  kind: CharacterOwnedKind;
  tags: Omit<ComponentProps<typeof TagFilterSwitcher>, "entity">;
  requirements?: ComponentProps<typeof RequirementFilter>;
  cast?: ComponentProps<typeof CastTimeFilter>;
  selection?: {
    label: string;
    value: string;
    defaultValue: string;
    choices: Record<string, string>;
    onChange: (value: string) => void;
  };
};

type Criterion = { key: string; label: string; remove: () => void };

/** The panel and the removable summary always share the list's actual selections.
 * Name, rank and character scope stay directly editable outside the panel. */
export function useCatalogCriteria({ kind, tags, requirements, cast, selection }: CatalogFilters) {
  const { index } = useTagFacets(kind);
  const criteria: Criterion[] = [];
  if (selection && selection.value !== selection.defaultValue) {
    criteria.push({ key: "selection", label: selection.choices[selection.value], remove: () => selection.onChange(selection.defaultValue) });
  }
  for (const time of cast?.selectedCastTimes ?? []) {
    criteria.push({ key: "time:" + time, label: time,
      remove: () => cast?.onSelectedCastTimesChange(cast.selectedCastTimes.filter(item => item !== time)) });
  }
  for (const filter of requirements?.value ?? []) {
    criteria.push({ key: "require:" + requirementFilterKey(filter), label: summarize(filter),
      remove: () => requirements?.onChange(requirements.value.filter(item => item !== filter)) });
  }
  for (const tag of tags.includedTags) {
    criteria.push({ key: "include:" + tag, label: tag,
      remove: () => tags.onIncludedTagsChange(tags.includedTags.filter(item => item !== tag)) });
  }
  for (const tag of tags.excludedTags) {
    criteria.push({ key: "exclude:" + tag, label: "Bez tagu " + tag,
      remove: () => tags.onExcludedTagsChange(tags.excludedTags.filter(item => item !== tag)) });
  }
  for (const filter of tags.facetFilters) {
    const facet = index.facets.find(item => item.key === filter.facetKey);
    const choices = filter.includeNone ? [...filter.tags, null] : filter.tags;
    for (const tag of choices) {
      const value = tag === null ? "— brak —" : facet?.values.find(item => item.tag === tag)?.label ?? tag;
      criteria.push({
        key: JSON.stringify(["facet", filter.facetKey, tag]),
        label: `${facet?.label ?? filter.facetKey}: ${value}`,
        remove: () => {
          const next = tag === null
            ? { ...filter, includeNone: false }
            : { ...filter, tags: filter.tags.filter(item => item !== tag) };
          const others = tags.facetFilters.filter(item => item !== filter);
          tags.onFacetFiltersChange(next.tags.length || next.includeNone ? [...others, next] : others);
        },
      });
    }
  }

  function reset() {
    if (selection && selection.value !== selection.defaultValue) selection.onChange(selection.defaultValue);
    if (cast?.selectedCastTimes.length) cast.onSelectedCastTimesChange([]);
    if (requirements?.value.length) requirements.onChange([]);
    if (tags.includedTags.length) tags.onIncludedTagsChange([]);
    if (tags.excludedTags.length) tags.onExcludedTagsChange([]);
    if (tags.facetFilters.length) tags.onFacetFiltersChange([]);
  }

  return { criteria, reset };
}
