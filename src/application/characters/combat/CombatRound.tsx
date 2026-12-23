"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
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

export function CombatRoundControls()
{
  const combat = useCombatRound();

  return (
    <section aria-label="Historia akcji" className="flex flex-col gap-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Runda {combat.round}</span>
        <Button type="button" onClick={combat.endTurn} disabled={combat.turnEnded}>Zakończ turę</Button>
        <Button type="button" onClick={combat.next}>Następna runda</Button>
        <Button type="button" variant="outline" onClick={combat.undo} disabled={!combat.canUndo}>Cofnij</Button>
        <Button type="button" variant="outline" onClick={combat.reset}>Reset walki</Button>
      </div>
      {combat.entries.length > 0 && (
        <ol className="flex flex-wrap gap-1">
          {combat.entries.map((entry, index) => (
            <li key={index}>
              <Badge className="max-w-full whitespace-normal break-words" variant={typeof entry === "string" ? "secondary" : "outline"}>
                {entry === "end" ? "Koniec rundy" : entry === "turnEnd" ? "Koniec tury" : (
                  <span>{entry.label}{entry.essenceCost !== undefined && ` (${entry.essenceCost} es.)`} · {actionCostLabel(entry)}</span>
                )}
              </Badge>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
