"use client";

import { useState } from "react";
import { canUseCombatAction, type CombatAction } from "@/domain/characters/combat/CombatActions";
import type { RollRecord } from "@/domain/diceRoller";
import type { Power } from "@/domain/characters/combat/Power";

type RecordedAction = CombatAction & {
  label: string;
  powerId?: string;
  essenceCost?: number;
  offenseId?: string;
  roll?: RollRecord;
};

export type VitalChange = {
  source: "manual" | "hit";
  reset?: "hp" | "barrier";
  hpBefore: number;
  hpAfter: number;
  barrierBefore: number;
  barrierAfter: number;
  incoming?: number;
  reduced?: number;
  undo: () => void;
};

type EssenceChange = {
  powerId: string;
  powerName: string;
  before: number;
  after: number;
  reset?: boolean;
};

export type RoundEvent = RecordedAction | (VitalChange & { kind: "vital" }) | (EssenceChange & { kind: "essence" }) | "turnEnd";
export type Entry = RoundEvent | "end";

export type RoundOptions = {
  powers?: readonly Pick<Power, "id" | "essence">[];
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
    entry === "end" || (entry !== "turnEnd" && entry.kind !== "vital" && entry.kind !== "essence"));
}

// Each action or manual change contributes exactly once. Undo removes its contribution.
function essenceChanges(entries: readonly Entry[])
{
  const offsets = new Map<string, number>();
  for (const entry of entries)
  {
    if (typeof entry === "string" || entry.kind === "vital" || entry.powerId === undefined) continue;
    const change = entry.kind === "essence" ? entry.after - entry.before : -(entry.essenceCost ?? 0);
    offsets.set(entry.powerId, (offsets.get(entry.powerId) ?? 0) + change);
  }
  return offsets;
}

export function useRoundHistory(options: RoundOptions = {}, standalone = false)
{
  const [entries, setEntries] = useState<Entry[]>([]);
  const [inCombat, setInCombat] = useState(standalone);
  const [resetCount, setResetCount] = useState(0);
  const [sessionId, setSessionId] = useState(0);
  const [initialEssence, setInitialEssence] = useState<ReadonlyMap<string, number>>(() => new Map());
  const essenceOffsets = inCombat ? essenceChanges(entries) : undefined;
  const availableEssence = ({ id, essence }: Pick<Power, "id" | "essence">) =>
    (initialEssence.get(id) ?? essence) + (essenceOffsets?.get(id) ?? 0);

  function snapshotEssence()
  {
    if (options.powers) setInitialEssence(new Map(options.powers.map(power => [power.id, availableEssence(power)])));
  }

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
    availableEssence,
    changeEssence: (change: EssenceChange) =>
    {
      if (change.before === change.after) return;
      const event = { kind: "essence" as const, ...change };
      if (inCombat) setEntries(previous => [...previous, event]);
      else setInitialEssence(previous => new Map(previous).set(change.powerId, change.after));
    },
    start: () =>
    {
      if (inCombat) return;
      options.onStart?.();
      snapshotEssence();
      setEntries([]);
      setSessionId(previous => previous + 1);
      setInCombat(true);
    },
    finish: () =>
    {
      if (!inCombat) return;
      options.onFinish?.();
      snapshotEssence();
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
