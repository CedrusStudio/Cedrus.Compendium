"use client";

import { useId, useRef, useState, type PropsWithChildren } from "react";
import { ChevronDown, Layers, List, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { displayedText } from "@/common/translations";
import { MAX_GRADE_FILTER, MIN_GRADE_FILTER } from "@/common/global/gradeFilter";
import { QuickTagsPanel, QuickTagsToggle } from "@/application/personalization/QuickTagsSection";
import RequirementFilter from "@/application/common/requirements/RequirementFilter";
import TagFilterSwitcher from "@/common/components/filters/TagFilterSwitcher";
import CastTimeFilter from "@/common/components/filters/CastTimeFilter";
import { useOptionalCompendiumCharacterScope } from "./character-scope/CompendiumCharacterScopeProvider";
import { CharacterOwnedFilter } from "./character-scope/CharacterOwnedFilter";
import { useCatalogCriteria, type CatalogFilters } from "./catalogCriteria";

type HeaderProps = PropsWithChildren<CatalogFilters & {
  searchInput: string;
  onNameChange: (value: string) => void;
  ranking?: {
    gradeFilter: string;
    handleGradeFilterChange: React.ChangeEventHandler<HTMLInputElement>;
    isGroupedView: boolean;
    toggleViewMode: () => void;
  };
}>;

export default function CatalogListHeader(props: HeaderProps) {
  const { searchInput, onNameChange, ranking, children } = props;
  // Session initialization replaces the server controls and would discard an early edit.
  const initializing = useOptionalCompendiumCharacterScope()?.sessionReady === false;
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const search = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const { criteria, reset } = useCatalogCriteria(props);
  const count = criteria.length;
  const groupAction = ranking?.isGroupedView ? "Pokaż płaską listę" : "Grupuj według nazwy";

  return (
    <div data-slot="list-header" inert={initializing} className="min-w-0 bg-background p-3 sm:px-4 lg:sticky lg:top-0 lg:z-10 lg:max-h-[50dvh] lg:overflow-y-auto">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <div className="flex min-w-0 basis-full items-center gap-1.5 min-[380px]:flex-[1_1_14rem] sm:gap-2">
          <div className="relative min-w-0 flex-1">
            <Input ref={search} name="search" type="text" autoComplete="off"
              aria-label={displayedText.searchByName} placeholder={displayedText.name}
              value={searchInput} onChange={event => onNameChange(event.target.value)}
              className="peer truncate pl-9 pointer-coarse:h-11 placeholder:capitalize not-placeholder-shown:pr-9 max-sm:not-placeholder-shown:pl-3" />
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground max-sm:peer-not-placeholder-shown:hidden" />
            {searchInput && (
              <Button type="button" variant="ghost" size="icon" className="absolute top-0 right-0 text-muted-foreground"
                aria-label="Wyczyść nazwę" onClick={() => { onNameChange(""); search.current?.focus(); }}>
                <X />
              </Button>
            )}
          </div>
          {ranking && <Input name="grade" type="number" inputMode="numeric" min={MIN_GRADE_FILTER} max={MAX_GRADE_FILTER}
            step={1} aria-label={displayedText.grade} placeholder={displayedText.grade}
            title={`Ranga od ${MIN_GRADE_FILTER} do ${MAX_GRADE_FILTER}`}
            value={ranking.gradeFilter} onChange={ranking.handleGradeFilterChange} className="w-23 max-w-[40%] shrink-0 px-2.5 placeholder:capitalize sm:w-26 pointer-coarse:h-11" />}
        </div>
        <Button type="button" ref={toggle} variant={expanded || count ? "secondary" : "outline"}
          aria-expanded={expanded} aria-controls={panelId} aria-label={count ? `Filtry (${count})` : "Filtry"}
          title="Filtry" className="group relative gap-2 max-sm:size-9 max-sm:p-0"
          onClick={() => setExpanded(!expanded)}>
          <SlidersHorizontal />
          <span className="max-sm:hidden">Filtry</span>
          {count > 0 && <span className="min-w-4 rounded-full bg-primary px-1 text-[11px] leading-4 text-primary-foreground max-sm:absolute max-sm:-top-1.5 max-sm:-right-1">{count}</span>}
          <ChevronDown className="max-sm:hidden group-aria-expanded:rotate-180" />
        </Button>
        <CharacterOwnedFilter kind={props.kind} />
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2 pointer-coarse:[&_[data-slot=sheet-trigger]]:h-11">
          {ranking && <Button type="button" variant="outline" size="icon" onClick={ranking.toggleViewMode} title={groupAction} aria-label={groupAction}>
            {ranking.isGroupedView ? <List /> : <Layers />}
          </Button>}
          {children}
        </div>
      </div>
      <div id={panelId} hidden={!expanded}
        onKeyDown={event => {
          if (event.key === "Escape" && !event.defaultPrevented && event.currentTarget.contains(event.target as Node)) {
            setExpanded(false);
            toggle.current?.focus();
          }
        }}>
        <FilterPanel {...props} />
      </div>
      {count > 0 && (
        <div role="group" aria-label="Aktywne filtry" className="mt-2 flex flex-wrap items-center gap-1.5">
          {!expanded && criteria.map(({ key, label, remove }) => (
            <Button key={key} type="button" variant="secondary" size="sm" className="h-7 max-w-full gap-1.5 text-xs"
              aria-label={`Usuń filtr ${label}`} title={label} onClick={() => { remove(); toggle.current?.focus(); }}>
              <span className="truncate">{label}</span><X className="size-3.5" />
            </Button>
          ))}
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground"
            onClick={() => { reset(); toggle.current?.focus(); }}>Wyczyść filtry</Button>
        </div>
      )}
    </div>
  );
}

function FilterPanel({ kind, tags, requirements, cast, selection }: CatalogFilters) {
  const [tagsOpen, setTagsOpen] = useState(true);
  const tagsId = useId();
  return (
    <div className="mt-1.5 flex flex-col gap-2 rounded-lg border bg-card px-2 py-1.5 text-card-foreground [&_[data-slot=quick-tags-panel]:empty]:hidden">
      {(cast || selection) && (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2 border-b pb-2">
          {cast && <div className="min-w-0 space-y-1">
            <div className="text-xs font-medium text-muted-foreground">Rodzaj akcji</div>
            <CastTimeFilter {...cast} />
          </div>}
          {selection && (
            <label className="flex min-w-0 max-w-full flex-col gap-1 text-xs font-medium text-muted-foreground max-sm:w-full">
              {selection.label}
              <span className="relative min-w-0">
                <select
                  className="h-9 w-full min-w-0 appearance-none truncate rounded-md border border-input bg-background ps-3 pe-10 text-sm text-foreground shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30 forced-colors:appearance-auto forced-colors:pe-3"
                  value={selection.value} onChange={event => selection.onChange(event.target.value)}>
                  {Object.entries(selection.choices).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <ChevronDown aria-hidden className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground forced-colors:hidden" />
              </span>
            </label>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <div data-slot="tag-filter-toolbar" className="flex max-w-full flex-wrap items-start gap-2">
          <TagFilterSwitcher entity={kind} {...tags} />
          <QuickTagsToggle open={tagsOpen} controlsId={tagsId} onOpenChange={setTagsOpen} />
        </div>
        {requirements && <RequirementFilter {...requirements} />}
      </div>
      <QuickTagsPanel id={tagsId} open={tagsOpen} context={kind === "powerSpecifications" ? "powers" : kind}
        includedTags={tags.includedTags} excludedTags={tags.excludedTags}
        onIncludedTagsChange={tags.onIncludedTagsChange} onExcludedTagsChange={tags.onExcludedTagsChange} />
    </div>
  );
}
