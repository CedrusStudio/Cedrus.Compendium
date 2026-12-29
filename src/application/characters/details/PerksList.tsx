"use client";

import { useMemo, useState } from "react";
import { Perk } from "@/domain/characters/Perk";
import { displayedText } from "@/common/translations";
import SummaryView from "@/application/common/SummaryView";
import { Input } from "@/common/components/ui/input";

export default function PerksList({ perks, title = displayedText.perks }: { perks: Perk[]; title?: string })
{
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const filteredPerks = useMemo(() =>
  {
    if (!q) return perks;
    return perks.filter(perk =>
      perk.name.toLowerCase().includes(q)
      || (perk.description ?? '').toLowerCase().includes(q)
      || perk.tags.some(tag => String(tag).toLowerCase().includes(q)),
    );
  }, [perks, q]);

  if (perks.length === 0) return null;

  return (
    <section className="min-w-0 space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold capitalize">
          {title} <span className="text-sm font-normal text-muted-foreground">· {perks.length}</span>
        </h2>
        <Input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Szukaj atutów"
          aria-label="Szukaj atutów"
          className="w-full sm:max-w-xs pointer-coarse:min-h-11"
        />
      </div>

      {filteredPerks.length > 0 ? (
        <ul className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
          {filteredPerks.map(perk => (
            <li key={perk.id} className="flex min-w-0 items-center rounded-md bg-muted p-2 wrap-anywhere">
              <SummaryView entity={perk} tagsVariant="outline" />
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          {displayedText.notFound}
        </p>
      )}
    </section>
  );
}
