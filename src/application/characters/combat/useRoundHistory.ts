"use client";

import { useState } from "react";
import { canUseCombatAction, type CombatAction } from "@/domain/characters/combat/CombatActions";
import type { RollRecord } from "@/domain/diceRoller";

type RecordedAction = CombatAction & {
  label: string;
  powerId?: string;
  essenceCost?: number;
  offenseId?: string;
  roll?: RollRecord;
};

export type VitalChange = {
  source: "manual" | "hit";
  hpBefore: number;
  hpAfter: number;
  barrierBefore: number;
  barrierAfter: number;
  incoming?: number;
  reduced?: number;
  undo: () => void;
};

export type RoundEvent = RecordedAction | (VitalChange & { kind: "vital" }) | "turnEnd";
export type Entry = RoundEvent | "end";

export type RoundOptions = {
  actionRestriction?: "all" | "maneuvers";
  allowAction?: (action: CombatAction) => boolean;
  onEndTurn?: () => void;
  onNextRound?: () => void;
  onReset?: () => void;
  onStart?: () => void;
  onFinish?: () => void;
};

function turnHasEnded(entries: readonly Entry[]): boolean
{
  return entries.lastIndexOf("turnEnd") > entries.lastIndexOf("end");
}

// Only actions and round boundaries spend the budget or advance cooldowns.
function actionHistory(entries: readonly Entry[])
{
  return entries.filter((entry): entry is RecordedAction | "end" =>
    entry === "end" || (entry !== "turnEnd" && entry.kind !== "vital"));
}

export function useRoundHistory(options: RoundOptions = {}, standalone = false)
{
  const [entries, setEntries] = useState<Entry[]>([]);
  const [inCombat, setInCombat] = useState(standalone);
  const [resetCount, setResetCount] = useState(0);
  const [sessionId, setSessionId] = useState(0);
  const last = entries.at(-1);
  const turnEnded = inCombat && turnHasEnded(entries);
  const history = inCombat ? actionHistory(entries) : [];

  function canUse(action: CombatAction, previous: readonly Entry[])
  {
    if (!inCombat || options.actionRestriction === "all" || options.allowAction?.(action) === false) return false;
    if (options.actionRestriction === "maneuvers" && action.kind === "maneuver") return false;
    if (turnHasEnded(previous) && !("castTime" in action
      && (action.castTime === "Natychmiastowa" || action.castTime === "Nadnatychmiastowa"))) return false;
    return canUseCombatAction(action, previous === entries ? history : actionHistory(previous));
  }

  return {
    entries, history, inCombat, sessionId, resetCount, turnEnded,
    round: history.filter(entry => entry === "end").length + 1,
    canUndo: inCombat && !!last && typeof last !== "string",
    hasActed: history.length > 0 && history.at(-1) !== "end",
    canUse: (action: CombatAction) => canUse(action, entries),
    useAction: (action: RecordedAction) =>
      setEntries(previous => canUse(action, previous) ? [...previous, action] : previous),
    recordVital: (change: VitalChange) =>
    {
      if (inCombat) setEntries(previous => [...previous, { kind: "vital", ...change }]);
    },
    start: () =>
    {
      if (inCombat) return;
      options.onStart?.();
      setEntries([]);
      setSessionId(previous => previous + 1);
      setInCombat(true);
    },
    finish: () =>
    {
      if (!inCombat) return;
      options.onFinish?.();
      setInCombat(false);
    },
    endTurn: () =>
    {
      if (!inCombat || turnEnded) return;
      setEntries(previous => [...previous, "turnEnd"]);
      options.onEndTurn?.();
    },
    next: () =>
    {
      if (!inCombat) return;
      if (!turnEnded) options.onEndTurn?.();
      setEntries(previous => turnHasEnded(previous) ? [...previous, "end"] : [...previous, "turnEnd", "end"]);
      options.onNextRound?.();
    },
    undo: () =>
    {
      if (!inCombat || !last || typeof last === "string") return;
      if (last.kind === "vital") last.undo();
      setEntries(entries.slice(0, -1));
    },
    reset: () =>
    {
      if (!inCombat) return;
      options.onReset?.();
      setEntries([]);
      setResetCount(previous => previous + 1);
    },
  };
}
