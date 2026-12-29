"use client";

import { History } from "lucide-react";
import { Button } from "@/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/ui/sheet";
import { actionCostLabel } from "@/domain/characters/combat/CombatActions";
import { calculateRollTotal, type RollRecord } from "@/domain/diceRoller";
import type { Entry, RoundEvent, VitalChange } from "./useRoundHistory";

function RollDetails({ roll }: { roll: RollRecord })
{
  return (
    <details className="mt-1 text-xs">
      <summary className="w-fit cursor-pointer py-2 font-medium">Kości i premie</summary>
      <ul className="divide-y rounded-lg bg-muted/60 px-3">
        {roll.preset.pools.map((pool, index) => {
          const dice = roll.dice[index];
          const total = calculateRollTotal({ ...roll.preset, modifier: 0, pools: [pool] }, [dice]);
          const bonus = pool.bonus * (pool.bonusScope === "die" ? dice.length : 1);
          const critical = dice.filter(die => die.critical).length * (pool.critical?.power ?? 0);
          return (
            <li key={index} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <div className="text-muted-foreground">{pool.label}{pool.amount > 0 && pool.grade > 0 && ` · ${pool.amount}k${pool.grade * 2}`}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {dice.map((die, dieIndex) => (
                    <span key={dieIndex} className={die.critical ? "rounded border bg-background px-1.5 font-bold" : "rounded bg-background px-1.5"}>
                      {die.value}{die.critical && <span aria-label="krytyk">★</span>}
                    </span>
                  ))}
                  {bonus !== 0 && <span>Premia {bonus > 0 && "+"}{bonus}</span>}
                  {critical > 0 && <span className="font-semibold">Kryt. +{critical}</span>}
                </div>
              </div>
              <strong className="shrink-0">{total}</strong>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function ResourceDelta({ label, before, after }: { label: string; before: number; after: number })
{
  if (before === after) return null;
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <span>{label} <span className="text-muted-foreground">{before} → {after}</span></span>
      <strong className={after > before ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>
        {after > before && "+"}{after - before}
      </strong>
    </div>
  );
}

function Change({ entry }: { entry: VitalChange })
{
  return (
    <>
      {entry.reset && (
        <p className="text-xs text-muted-foreground">
          {entry.reset === "hp" ? "Przywrócono bazowe zdrowie" : "Przywrócono bazową barierę"}
        </p>
      )}
      {entry.source === "hit" && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-medium">Przyjęte trafienie</span>
          <span className="text-xs text-muted-foreground">{entry.incoming} → {entry.reduced} po redukcji</span>
        </div>
      )}
      <ResourceDelta label="Bariera" before={entry.barrierBefore} after={entry.barrierAfter} />
      <ResourceDelta label="Zdrowie" before={entry.hpBefore} after={entry.hpAfter} />
    </>
  );
}

function EventLine({ entry, compact = false }: { entry: RoundEvent; compact?: boolean })
{
  if (entry === "turnEnd") return <p className="flex items-center gap-2 text-xs text-muted-foreground">Po turze<span className="h-px flex-1 bg-border" /></p>;
  if (entry.kind === "vital") return <Change entry={entry} />;
  if (entry.kind === "essence")
  {
    return (
      <>
        {entry.reset && <p className="text-xs text-muted-foreground">Przywrócono bazową esencję</p>}
        <ResourceDelta label={`Esencja · ${entry.powerName}`} before={entry.before} after={entry.after} />
      </>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 font-medium">{entry.label}{entry.essenceCost !== undefined && ` (${entry.essenceCost} es.)`} · {actionCostLabel(entry)}</span>
        {entry.kind === "attack" && (
          entry.roll ? <strong>{entry.roll.total} obr.</strong> : <span className="text-xs text-muted-foreground">Bez rzutu</span>
        )}
      </div>
      {!compact && entry.roll && <RollDetails roll={entry.roll} />}
    </>
  );
}

export function LatestEvent({ entries }: { entries: Entry[] })
{
  const entry = entries.at(entries.at(-1) === "turnEnd" ? -2 : -1);
  if (!entry || entry === "end") return null;
  return (
    <div role="status" className="-mt-2 min-w-0 rounded-lg bg-muted/60 px-3 py-2 text-sm tabular-nums [overflow-wrap:anywhere]">
      <EventLine entry={entry} compact />
    </div>
  );
}

function HistoryRounds({ entries, archived }: { entries: Entry[]; archived: boolean })
{
  const rounds: RoundEvent[][] = [[]];
  for (const [index, entry] of entries.entries())
  {
    if (entry === "end") rounds.push([]);
    else if (entry === "turnEnd" && (index === entries.length - 1 || entries[index + 1] === "end")) continue;
    else rounds[rounds.length - 1].push(entry);
  }

  return (
    <div className="space-y-3 px-4 pb-6">
      {rounds.reverse().map((round, index) => (
        <details key={rounds.length - index} className="rounded-xl border px-3" open={index === 0}>
          <summary className="cursor-pointer py-3 text-sm">
            <h3 className="inline font-semibold">Runda {rounds.length - index}</h3>
            {!archived && index === 0 && <span className="ml-2 text-xs text-muted-foreground">Bieżąca</span>}
          </summary>
          {round.length === 0 && <p className="pb-3 text-sm text-muted-foreground">Brak wpisów w tej rundzie.</p>}
          <ol className="space-y-3 text-sm tabular-nums [overflow-wrap:anywhere] last:pb-3 empty:hidden">
            {round.map((entry, position) => (
              <li key={position} className={entry === "turnEnd" ? "" : "border-l-2 pl-3"}>
                <EventLine entry={entry} />
              </li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  );
}

export function RoundHistory({ entries, archived = false }: { entries: Entry[]; archived?: boolean })
{
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" size={archived ? "sm" : "icon"} className={archived ? "min-h-10 px-2" : "size-11"} variant="ghost"
          aria-label={archived ? "Ostatnia walka" : "Historia rund"} title={archived ? "Ostatnia walka" : "Historia rund"}>
          <History aria-hidden />{archived && "Ostatnia walka"}
        </Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Historia rund</SheetTitle>
          <SheetDescription>
            {archived ? "Ostatnia walka. " : ""}Wynik ataku pokazuje obrażenia przed obroną celu.
          </SheetDescription>
        </SheetHeader>
        <HistoryRounds entries={entries} archived={archived} />
      </SheetContent>
    </Sheet>
  );
}
