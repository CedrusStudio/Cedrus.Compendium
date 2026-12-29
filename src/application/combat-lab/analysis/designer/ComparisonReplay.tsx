import { useId, useMemo, type RefObject } from "react";
import {
  reproducePairedFight,
  type PairedComparisonResult,
} from "@/domain/combat-lab/analysis/designer/pairedComparison";
import { pairedEventFieldChanges } from "@/domain/combat-lab/analysis/designer/pairedEvents";
import type { SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { buildReplayFrames, type ReplayFrame } from "@/domain/combat-lab/replay/buildReplayFrames";
import { Card } from "@/ui/card";
import { cn } from "@/lib/utils";

import type { SampleLink } from "./AbilitySeriesPanel";
import { observationLabel, traceReason } from "../../report/abilityLabels";

type ReplayProps = {
  sample?: SampleLink;
  headingRef: RefObject<HTMLHeadingElement | null>;
  titleId: string;
  baseline: SavedSimulationConfiguration;
  variant: SavedSimulationConfiguration;
  labels: readonly [string, string];
  pairs: PairedComparisonResult["pairs"];
  seed: number | undefined;
  onChooseSeed: (seed: number) => void;
};

function contestContext(frames: ReplayFrame[], frame: ReplayFrame)
{
  const test = frame.event;
  if (test.kind !== "contestedTest") return;
  const bonus = frames.slice(0, frame.index).findLast(({ event }) =>
    event.kind === "artificeBonus" && event.actorId === test.sourceId && event.change !== "queued")?.event;
  if (bonus?.kind !== "artificeBonus" || bonus.change !== "active") return;
  const fixed = "Bez premii Podstępnego Zwrotu (+" + bonus.amount + ") przy tych samych rzutach i obronie wynik testu wyniósłby "
    + (test.attackerResult - bonus.amount) + " do " + test.defenderResult + ".";
  // Only a second contest for Trick Kick and the reroll phase can intervene within this blow.
  let index = frame.index + 1;
  const kick = frames[index]?.event;
  if (kick?.kind === "contestedTest" && kick.warriorContest?.kind === "trickKick"
    && test.warriorContest?.kind !== "trickKick" && kick.sourceId === test.sourceId && kick.targetId === test.targetId)
    index++;
  const decision = frames[index]?.event;
  if (decision?.kind === "decision" && decision.phase === "reroll"
    && decision.actorId === test.sourceId && decision.targetId === test.targetId)
  {
    index++;
    const reroll = frames[index]?.event;
    if (!decision.declined && reroll?.kind === "maneuver" && decision.choice === reroll.maneuverName
      && reroll.actorId === test.sourceId && reroll.targetId === test.targetId)
      index++;
  }
  const next = frames[index]?.event;
  if (next?.kind !== "attack" && next?.kind !== "rangedAttack") return fixed;
  if (next.actorId !== test.sourceId || next.targetId !== test.targetId) return fixed;
  const before = frame.combatants.find(actor => actor.id === test.targetId);
  return before ? fixed + " Utrata PŻ celu po całym ataku · " + Math.max(0, before.hp - next.remainingHp) + "." : fixed;
}

export function ComparisonReplay({ headingRef, titleId, baseline, variant, labels, pairs, seed, sample, onChooseSeed }: ReplayProps)
{
  const seedId = useId();
  const replay = useMemo(() =>
  {
    if (seed === undefined) return undefined;
    try
    {
      const pair = reproducePairedFight(baseline, variant, seed);
      return {
        difference: pair.difference,
        baseline: buildReplayFrames(pair.baseline),
        variant: buildReplayFrames(pair.variant),
        fields: pair.difference ? pairedEventFieldChanges(pair.baseline, pair.variant, pair.difference.index) : [],
      };
    }
    catch
    {
      return undefined;
    }
  }, [baseline, variant, seed]);

  const series = [`Baza · ${labels[0]}`, `Wariant · ${labels[1]}`] as const;
  const frame = sample && sample.seed === seed ? replay?.[sample.arm][sample.eventIndex] : undefined;
  const difference = replay?.difference;
  const status = seed === undefined ? "Wybierz ziarno lub słupek powyżej."
    : replay ? (difference ? `Pierwsza różnica w zdarzeniu ${difference.index + 1}.` : "Przebiegi dla tego ziarna są identyczne.")
    : "Nie udało się odtworzyć pary dla tego ziarna.";

  return (
    <Card role="region" aria-labelledby={titleId} className="gap-3 px-3 py-4 sm:px-4">
      <h4 id={titleId} ref={headingRef} tabIndex={-1} className="scroll-mt-24 text-base font-semibold focus:outline-2 focus:outline-offset-2 focus:outline-ring">
        Powtórka porównawcza
      </h4>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label htmlFor={seedId} className="text-sm font-medium">Ziarno pojedynku</label>
        <select
          id={seedId}
          className="min-h-9 min-w-0 max-w-full rounded-md border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
          value={seed ?? ""}
          onChange={event => onChooseSeed(Number(event.target.value))}
        >
          <option value="" disabled>Wybierz ziarno</option>
          {pairs.map(pair => <option key={pair.seed} value={pair.seed}>{pair.seed}</option>)}
        </select>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">{status}</p>
      {sample && frame && (
        <section aria-label="Wybrane zdarzenie zdolności" className="rounded-lg border border-primary/40 bg-muted/50 p-3 text-sm">
          <h5 className="font-semibold">{sample.arm === "baseline" ? "Baza" : "Wariant"} · {sample.label}</h5>
          <p>{observationLabel(sample)} · zdarzenie {sample.eventIndex + 1}{frame.round > 0 && " · runda " + frame.round}</p>
          {sample.grade !== undefined && <p>Ranga w zdarzeniu · {sample.grade}
            {sample.choice && (sample.choice === "attack" ? " · atak" : " · obrona")}</p>}
          <p>{frame.label}</p>
          <p>{sample.detail === "artifice-contest-win-changed" && replay
            ? contestContext(replay[sample.arm], frame) ?? traceReason(sample) : traceReason(sample)}</p>
        </section>
      )}
      {replay?.baseline && replay.variant && difference && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <ReplayContext label={series[0]} frames={replay.baseline} index={difference.index} />
            <ReplayContext label={series[1]} frames={replay.variant} index={difference.index} />
          </div>
          {replay.fields && replay.fields.length > 0 && (
            <div className="min-w-0 rounded-lg border px-3 py-2">
              <h5 className="text-sm font-semibold">Zmiany w zdarzeniu</h5>
              <dl className="mt-1 divide-y text-sm">
                {replay.fields.map(({ path, baseline, variant }) => (
                  <div key={JSON.stringify(path)} className="grid gap-1 py-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                    <dt className="min-w-0 font-medium">{path.map(fieldLabel).join(" · ")}</dt>
                    <dd className="grid min-w-0 grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <span className="block text-xs text-muted-foreground">Baza</span>
                        <span className="tabular-nums">{fieldValue(baseline)}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs text-muted-foreground">Wariant</span>
                        <span className="tabular-nums">{fieldValue(variant)}</span>
                      </div>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function ReplayContext({ label, frames, index }: { label: string; frames: ReplayFrame[]; index: number })
{
  const start = Math.max(0, index - 2);
  const end = Math.min(Math.max(frames.length, index + 1), index + 3);
  const context = Array.from({ length: end - start }, (_, offset) => start + offset);

  return (
    <div className="min-w-0 rounded-lg border p-2.5">
      <h5 className="px-1 text-sm font-semibold">{label}</h5>
      <ol start={start + 1} className="mt-1 space-y-0.5">
        {context.map(eventIndex =>
        {
          const frame = frames[eventIndex];
          const isFirstDifference = eventIndex === index;
          return (
            <li
              key={eventIndex}
              aria-current={isFirstDifference ? "step" : undefined}
              className={cn("rounded px-1.5 py-1 text-sm", isFirstDifference && "bg-accent text-accent-foreground")}
            >
              <span className="block text-xs text-muted-foreground">
                Zdarzenie {eventIndex + 1}{frame && frame.round > 0 ? ` · runda ${frame.round}` : ""}
                {isFirstDifference && " · pierwsza różnica"}
              </span>
              <span>{frame?.label ?? "Brak zdarzenia. Dziennik tej próby już się zakończył."}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const fieldLabels: Readonly<Record<string, string>> = {
  actorId: "Identyfikator wykonawcy",
  amount: "Wartość",
  attackRoll: "Rzut ataku",
  chance: "Szansa",
  choice: "Wybór",
  combatants: "Uczestnicy",
  cooldown: "Czas odnowienia",
  costEssence: "Koszt esencji",
  critical: "Trafienie krytyczne",
  dealt: "Zadane obrażenia",
  defense: "Obrona",
  declined: "Rezygnacja",
  duration: "Czas trwania",
  expectedDamage: "Przewidywane obrażenia",
  hit: "Trafienie",
  hp: "PŻ",
  immunityDice: "Kości niewrażliwości",
  immunityRemoved: "Odjęte kości niewrażliwości",
  margin: "Margines",
  maxHp: "Maksymalne PŻ",
  name: "Nazwa",
  order: "Kolejność",
  passed: "Sukces",
  raw: "Wynik rzutu na obrażenia",
  reason: "Powód",
  reduced: "Obrażenia po redukcji",
  reduction: "Redukcja",
  remainingEssence: "Pozostała esencja",
  remainingHp: "Pozostałe PŻ",
  resistance: "Odporność",
  roll: "Wynik rzutu",
  round: "Runda",
  rounds: "Liczba rund",
  sourceId: "Identyfikator źródła",
  st: "Stopień trudności",
  stacks: "Liczba kumulacji",
  stWithoutCover: "Stopień trudności bez osłony",
  targetId: "Identyfikator celu",
  threat: "Ocena zagrożenia",
  unavailable: "Niedostępność",
};

function fieldLabel(key: string): string
{
  return /^\d+$/.test(key) ? `pozycja ${Number(key) + 1}` : fieldLabels[key] ?? key;
}

function fieldValue(value: unknown): string
{
  if (value === undefined || value === null) return "—";
  if (typeof value === "boolean") return value ? "tak" : "nie";
  if (typeof value === "number") return String(value).replace(".", ",");
  if (typeof value === "string") return value || "—";
  return JSON.stringify(value);
}
