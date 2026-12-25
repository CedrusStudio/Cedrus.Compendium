"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { ChevronRight, History, RotateCcw, Undo2 } from "lucide-react";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/ui/sheet";
import { actionCostLabel, canUseCombatAction, type CombatAction } from "@/domain/characters/combat/CombatActions";

type RecordedAction = CombatAction &
{
  label: string;
  powerId?: string;
  essenceCost?: number;
};

type Entry = RecordedAction | "end" | "turnEnd";
type ActionRestriction = "all" | "maneuvers";

function turnHasEnded(history: readonly Entry[]): boolean
{
  return history.lastIndexOf("turnEnd") > history.lastIndexOf("end");
}

function allowsPostTurnAction(action: CombatAction): boolean
{
  return "castTime" in action
    && (action.castTime === "Natychmiastowa" || action.castTime === "Nadnatychmiastowa");
}

type RoundOptions = {
  actionRestriction?: ActionRestriction;
  allowAction?: (action: CombatAction) => boolean;
  onEndTurn?: () => void;
  onNextRound?: () => void;
  onReset?: () => void;
};

function useRoundHistory({ actionRestriction, allowAction, onEndTurn, onNextRound, onReset }: RoundOptions = {})
{
  const [history, setHistory] = useState<Entry[]>([]);
  const [resetCount, setResetCount] = useState(0);

  const canUse = (action: CombatAction, entries: readonly Entry[]) =>
    actionRestriction !== "all"
    && (!allowAction || allowAction(action))
    && !(actionRestriction === "maneuvers" && action.kind === "maneuver")
    && (!turnHasEnded(entries) || allowsPostTurnAction(action))
    && canUseCombatAction(action, entries.filter(entry => entry !== "turnEnd"));

  return {
    history: history.filter(entry => entry !== "turnEnd"),
    entries: history,
    resetCount,
    round: history.filter(entry => entry === "end").length + 1,
    turnEnded: turnHasEnded(history),
    canUndo: history.length > 0 && typeof history.at(-1) !== "string",
    hasActed: history.slice(history.lastIndexOf("end") + 1).some(entry => typeof entry !== "string"),
    canUse: (action: CombatAction) => canUse(action, history),
    useAction: (action: RecordedAction) =>
      setHistory(previous => canUse(action, previous) ? [...previous, action] : previous),
    endTurn: () =>
    {
      if (turnHasEnded(history)) return;
      setHistory(previous => [...previous, "turnEnd"]);
      onEndTurn?.();
    },
    next: () =>
    {
      if (!turnHasEnded(history)) onEndTurn?.();
      setHistory(previous => turnHasEnded(previous) ? [...previous, "end"] : [...previous, "turnEnd", "end"]);
      onNextRound?.();
    },
    undo: () => setHistory(previous => typeof previous.at(-1) === "string" ? previous : previous.slice(0, -1)),
    reset: () =>
    {
      onReset?.();
      setHistory([]);
      setResetCount(previous => previous + 1);
    },
  };
}

const CombatRoundContext = createContext<ReturnType<typeof useRoundHistory> | null>(null);

export function CombatRoundProvider({ children, ...options }: RoundOptions & { children: ReactNode })
{
  const combat = useRoundHistory(options);
  return <CombatRoundContext.Provider value={combat}>{children}</CombatRoundContext.Provider>;
}

export function useCombatRound()
{
  const shared = useContext(CombatRoundContext);
  const local = useRoundHistory();
  return { ...(shared ?? local), shared: shared !== null };
}

function RoundEntries({ entries }: { entries: Entry[] })
{
  return (
    <ol className="flex flex-wrap gap-1">
      {entries.map((entry, index) => (
        <li key={index} className="min-w-0 max-w-full [overflow-wrap:anywhere]">
          <Badge className="max-w-full whitespace-normal break-words" variant={typeof entry === "string" ? "secondary" : "outline"}>
            {typeof entry === "string" ? "Koniec tury" : (
              <span>{entry.label}{entry.essenceCost !== undefined && ` (${entry.essenceCost} es.)`} · {actionCostLabel(entry)}</span>
            )}
          </Badge>
        </li>
      ))}
    </ol>
  );
}

function PreviousRounds({ entries }: { entries: Entry[] })
{
  const rounds: Entry[][] = [];
  let start = 0;
  entries.forEach((entry, index) => {
    if (entry !== "end") return;
    rounds.push(entries.slice(start, index));
    start = index + 1;
  });

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" size="icon" className="size-8" variant="ghost" aria-label="Historia rund" title="Historia rund">
          <History aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Historia rund</SheetTitle>
          <SheetDescription>Akcje z zakończonych rund, od najnowszej.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          {rounds.reverse().map((round, index) => (
            <section key={rounds.length - index}>
              <h3 className="mb-1 text-sm font-semibold">Runda {rounds.length - index}</h3>
              <RoundEntries entries={round} />
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function CombatRoundControls({ children, passives }: { children?: ReactNode; passives?: ReactNode })
{
  const combat = useCombatRound();
  const current = combat.entries.slice(combat.entries.lastIndexOf("end") + 1);

  return (
    <section aria-label="Historia akcji" className="@container min-w-0 space-y-2 rounded-xl border bg-card px-2 py-2 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="px-1 text-sm font-semibold whitespace-nowrap tabular-nums" aria-live="polite">Runda {combat.round}</span>
        {children && <div className="order-3 w-full @min-[34rem]:order-none @min-[34rem]:w-auto">{children}</div>}
        {passives}
        <div className="order-4 flex w-full flex-wrap gap-1 @min-[48rem]:order-none @min-[48rem]:ml-auto @min-[48rem]:w-auto">
          <Button type="button" size="sm" className="flex-1" variant="outline" onClick={combat.endTurn} disabled={combat.turnEnded}>
            Zakończ turę
          </Button>
          <Button type="button" size="sm" className="flex-1" onClick={combat.next}>
            Następna runda<ChevronRight className="hidden @min-[22rem]:block" aria-hidden />
          </Button>
        </div>
        <div className="flex items-center gap-0.5">
          {combat.round > 1 && <PreviousRounds entries={combat.entries} />}
          <Button type="button" size="icon" className="size-8" variant="ghost" aria-label="Cofnij" title="Cofnij ostatnią akcję" onClick={combat.undo} disabled={!combat.canUndo}>
            <Undo2 aria-hidden />
          </Button>
          <Button type="button" size="icon" className="size-8 text-muted-foreground" variant="ghost" aria-label="Reset walki" title="Reset walki" onClick={combat.reset}>
            <RotateCcw aria-hidden />
          </Button>
        </div>
      </div>
      {current.length > 0 && <RoundEntries entries={current} />}
    </section>
  );
}
