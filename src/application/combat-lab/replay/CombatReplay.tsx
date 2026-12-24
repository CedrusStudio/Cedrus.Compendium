"use client";

/**
 * Combat Replay — steps through a `CombatLog` turn by turn. Because the log is
 * deterministic and already carries every hp/status change, this component
 * recomputes nothing: it folds the log into frames (`buildReplayFrames`) once
 * and scrubs an index over them.
 */

import type { SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { AbilityTrace } from "./AbilityTrace";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { buildReplayFrames } from "@/domain/combat-lab/replay/buildReplayFrames";
import { statusLabelsPl } from "@/domain/combat-lab/i18n/labels";
import { Button } from "@/common/components/ui/button";
import { Card } from "@/common/components/ui/card";
import { Badge } from "@/common/components/ui/badge";
import { cn } from "@/lib/utils";

export type CombatReplayProps =
{
  log: CombatLog;
  configuration?: SavedSimulationConfiguration;
  /** Autoplay interval in ms. Default 700. */
  intervalMs?: number;
};

export function CombatReplay({ log, configuration, intervalMs = 700 }: CombatReplayProps)
{
  const frames = useMemo(() => buildReplayFrames(log), [log]);
  const journalRef = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showDecisions, setShowDecisions] = useState(false);
  const decisionFrames = useMemo(() => frames.filter(entry => entry.event.kind === "decision"), [frames]);
  const journal = showDecisions && decisionFrames.length > 0 ? decisionFrames : frames;

  const lastIndex = frames.length - 1;
  const frame = frames[Math.min(index, lastIndex)];
  if (playing && index >= lastIndex) setPlaying(false);

  useEffect(() =>
  {
    if (!playing || index >= lastIndex) return;
    const timer = setTimeout(() => setIndex(i => Math.min(i + 1, lastIndex)), intervalMs);
    return () => clearTimeout(timer);
  }, [playing, index, lastIndex, intervalMs]);

  if (!frame) return null;

  const clamp = (value: number) => Math.max(0, Math.min(lastIndex, value));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {frame.combatants.map(combatant => (
          <Card key={combatant.id} className="min-w-0 w-full sm:flex-1 sm:min-w-[200px] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{combatant.name}</span>
              <span className="text-sm text-muted-foreground">
                {combatant.hp} / {combatant.maxHp}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded bg-muted">
              <div
                className={cn("h-full rounded transition-all", combatant.hp <= 0 ? "bg-destructive" : "bg-primary")}
                style={{ width: `${Math.max(0, Math.min(100, (combatant.hp / combatant.maxHp) * 100))}%` }}
              />
            </div>
            {combatant.temporaryHp > 0 && (
              <p className="mt-2 text-sm text-muted-foreground">{combatant.temporaryHp} tymczasowych PŻ</p>
            )}
            {combatant.statuses.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {combatant.statuses.map(status => (
                  <Badge key={status} variant="secondary" className="text-xs">
                    {statusLabelsPl[status]}
                  </Badge>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => setIndex(0)} aria-label="Początek">
          <ChevronFirst className="size-4" />
        </Button>
        <Button variant="outline" size="icon" onClick={() => setIndex(i => clamp(i - 1))} aria-label="Poprzednia">
          <ChevronLeft className="size-4" />
        </Button>
        <Button variant="outline" size="icon" onClick={() => setPlaying(p => !p)} aria-label={playing ? "Pauza" : "Odtwórz"}>
          {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        </Button>
        <Button variant="outline" size="icon" onClick={() => setIndex(i => clamp(i + 1))} aria-label="Następna">
          <ChevronRight className="size-4" />
        </Button>
        <Button variant="outline" size="icon" onClick={() => setIndex(lastIndex)} aria-label="Koniec">
          <ChevronLast className="size-4" />
        </Button>

        <input
          type="range"
          min={0}
          max={lastIndex}
          value={Math.min(index, lastIndex)}
          onChange={e => { setPlaying(false); setIndex(clamp(Number(e.target.value))); }}
          className="min-w-0 basis-full sm:basis-auto sm:flex-1 accent-primary"
          aria-label="Przewijanie"
        />
        <span className="w-20 text-right text-sm text-muted-foreground tabular-nums">
          {Math.min(index, lastIndex) + 1} / {frames.length}
        </span>
      </div>

      {configuration && <AbilityTrace log={log} configuration={configuration} onJump={target => {
        setPlaying(false);
        setShowDecisions(false);
        setIndex(target);
        requestAnimationFrame(() => journalRef.current?.querySelector<HTMLButtonElement>('[aria-current="step"]')?.focus());
      }} />}

      <section ref={journalRef} aria-label="Dziennik walki" className="space-y-2">
        {decisionFrames.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="mr-auto text-sm font-medium">Dziennik walki</h4>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filtr dziennika">
              <Button variant={showDecisions ? "outline" : "secondary"} size="sm" aria-pressed={!showDecisions} onClick={() => setShowDecisions(false)}>
                Wszystkie zdarzenia
              </Button>
              <Button variant={showDecisions ? "secondary" : "outline"} size="sm" aria-pressed={showDecisions} onClick={() => setShowDecisions(true)}>
                Tylko decyzje ({decisionFrames.length})
              </Button>
            </div>
          </div>
        )}
        <Card className="max-h-64 overflow-y-auto p-0">
          <ul className="divide-y text-sm">
            {journal.map(entry => (
              <li key={entry.index}>
                <button
                  type="button"
                  aria-current={entry.index === frame.index ? "step" : undefined}
                  className={cn(
                    "w-full px-3 py-1.5 text-left [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    entry.index === frame.index ? "bg-accent font-medium" : "hover:bg-muted/50",
                    entry.event.kind === "roundStart" && "text-muted-foreground",
                  )}
                  onClick={() => { setPlaying(false); setIndex(entry.index); }}
                >
                  {showDecisions && <span className="mr-2 text-xs text-muted-foreground">Runda {entry.round}</span>}
                  {entry.label}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </div>
  );
}
