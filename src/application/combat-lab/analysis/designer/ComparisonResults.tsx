"use client";

import { useId, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import type {
  PairedComparisonResult,
  PairedFightMetrics,
  PairedOutcome,
} from "@/domain/combat-lab/analysis/designer/pairedComparison";
import type { SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import type { ManeuverUse } from "@/domain/combat-lab/simulation/RawResult";
import { Card } from "@/ui/card";
import { cn } from "@/lib/utils";
import type { Study } from "@/domain/combat-lab/analysis/designer/study";
import { AbilitySeriesPanel, type SampleLink } from "./AbilitySeriesPanel";
import { ComparisonReplay } from "./ComparisonReplay";

type ComparisonResultsProps = {
  baseline: SavedSimulationConfiguration;
  variant: SavedSimulationConfiguration;
  evidence?: Study["evidence"];
  result: PairedComparisonResult;
  labels: readonly [string, string];
};

type ChartRow = {
  label: string;
  values: [number, number];
  contribution: (fight: PairedFightMetrics) => number;
};

const outcomes: readonly [PairedOutcome, string][] = [
  ["eliminationWin", "A eliminuje B"],
  ["eliminationLoss", "B eliminuje A"],
  ["timeoutWin", "Przewaga PŻ strony A przy limicie rund"],
  ["timeoutLoss", "Przewaga PŻ strony B przy limicie rund"],
  ["draw", "Remis przez obustronną eliminację"],
  ["unresolved", "Remis PŻ przy limicie rund"],
];

const number = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 3 });
const signed = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 3, signDisplay: "exceptZero" });
const percent = new Intl.NumberFormat("pl-PL", { style: "percent", maximumFractionDigits: 1 });
const seriesNames = ["Baza", "Wariant"] as const;
const seriesColors = ["bg-chart-1", "bg-chart-2"] as const;

export function ComparisonResults({ baseline, variant, result, labels, evidence }: ComparisonResultsProps)
{
  const titleId = useId();
  const replayId = useId();
  const replayHeading = useRef<HTMLHeadingElement>(null);
  const [selectedSeed, setSelectedSeed] = useState<number>();
  const [sample, setSample] = useState<SampleLink>();
  const { pairs } = result;
  const seed = selectedSeed !== undefined && pairs.some(pair => pair.seed === selectedSeed)
    ? selectedSeed : undefined;

  if (pairs.length === 0)
    return <p className="text-sm text-muted-foreground">Brak par pojedynków do porównania.</p>;

  const outcomeRows: ChartRow[] = outcomes.map(([outcome, label]) => ({
    label,
    values: [result.baseline.outcomes[outcome], result.variant.outcomes[outcome]],
    contribution: fight => Number(fight.outcome === outcome),
  }));
  const roundCounts = [...new Set([...Object.keys(result.baseline.rounds), ...Object.keys(result.variant.rounds)])]
    .map(Number).sort((a, b) => a - b);
  const roundRows: ChartRow[] = roundCounts.map(round => ({
    label: `Liczba rund · ${round}`,
    values: [result.baseline.rounds[round] ?? 0, result.variant.rounds[round] ?? 0],
    contribution: fight => Number(fight.rounds === round),
  }));
  const showReplay = (matchingSeed: number) =>
  {
    setSample(undefined);
    setSelectedSeed(matchingSeed);
    replayHeading.current?.focus();
  };
  const sharedChartProps = { labels, pairs, onChooseSeed: showReplay };
  const differingPairs = pairs.filter(pair => pair.difference !== null).length;
  const formatFrequency = (value: number) => `${number.format(value)} (${percent.format(value / pairs.length)})`;

  return (
    <section aria-labelledby={titleId} className="space-y-4 [overflow-wrap:anywhere]">
      <div>
        <h3 id={titleId} className="text-lg font-semibold">Wyniki porównania</h3>
        <p className="text-sm text-muted-foreground">
          Pary o różnym przebiegu · {number.format(differingPairs)} / {number.format(pairs.length)}.
          Wybierz słupek, aby odtworzyć parę.
        </p>
        <a
          href={`#${replayId}`}
          className="mt-1 inline-flex min-h-7 items-center gap-1 text-sm font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
        >
          Przejdź do wyboru ziarna
          <ArrowDown aria-hidden="true" className="size-3.5 shrink-0" />
        </a>
      </div>

      {evidence && <AbilitySeriesPanel baseline={baseline} variant={variant} evidence={evidence} count={pairs.length}
        onSample={link => { showReplay(link.seed); setSample(link); }} />}

      <ul className="grid gap-2 sm:grid-cols-2" aria-label="Próby w porównaniu">
        {[baseline, variant].map((configuration, index) => (
          <li key={seriesNames[index]} className="min-w-0 rounded-lg border bg-card p-3 text-sm">
            <div className="flex items-start gap-2 font-semibold">
              <span aria-hidden="true" className={cn("mt-1.5 size-2.5 shrink-0 rounded-sm", seriesColors[index])} />
              <span>{seriesNames[index]} · {labels[index]}</span>
            </div>
            <p className="mt-1 text-muted-foreground">A · {configuration.a.name} / B · {configuration.b.name}</p>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <ChartPanel title="Rozstrzygnięcia" rows={outcomeRows} format={formatFrequency} {...sharedChartProps} />
        <div className="grid min-w-0 gap-4">
          <ChartPanel
            title="Utrata PŻ"
            description="Średnia suma rzeczywistych ubytków PŻ na pojedynek, także tych później wyleczonych."
            rows={sideRows(result, "hpLost")}
            {...sharedChartProps}
          />
          <ChartPanel
            title="Utrata tur"
            description="Średnia liczba tur pominiętych z powodu kontroli lub wstawania po obaleniu."
            rows={sideRows(result, "lostTurns")}
            {...sharedChartProps}
          />
        </div>
        <ChartPanel title="Rozkład długości walk" rows={roundRows} format={formatFrequency} {...sharedChartProps} />
        <ChartPanel
          title="Użycie manewrów i reakcji"
          description="Łączna liczba użyć we wszystkich pojedynkach."
          rows={maneuverRows(result)}
          empty="W żadnej próbie nie użyto manewrów ani reakcji."
          {...sharedChartProps}
        />
      </div>

      <ComparisonReplay
        headingRef={replayHeading}
        titleId={replayId}
        baseline={baseline}
        variant={variant}
        labels={labels}
        pairs={pairs}
        seed={seed}
        sample={sample}
        onChooseSeed={next => { setSelectedSeed(next); setSample(undefined); }}
      />
    </section>
  );
}

function sideRows(result: PairedComparisonResult, metric: "hpLost" | "lostTurns"): ChartRow[]
{
  return (["A", "B"] as const).map(side => ({
    label: `Strona ${side}`,
    values: [result.baseline[metric][side] / result.pairs.length, result.variant[metric][side] / result.pairs.length],
    contribution: fight => fight[metric][side],
  }));
}

function maneuverKey(use: ManeuverUse): string
{
  return JSON.stringify([use.side, use.kind, use.name]);
}

function maneuverRows({ baseline, variant }: PairedComparisonResult): ChartRow[]
{
  const baselineUses = new Map(baseline.maneuverUses.map(use => [maneuverKey(use), use]));
  const variantUses = new Map(variant.maneuverUses.map(use => [maneuverKey(use), use]));
  const keys = new Set([...baselineUses.keys(), ...variantUses.keys()]);
  const rows: ChartRow[] = [];
  for (const key of keys)
  {
    const baseUse = baselineUses.get(key);
    const variantUse = variantUses.get(key);
    const use = baseUse ?? variantUse;
    if (!use) continue;

    const { side, kind, name } = use;
    rows.push({
      label: `${name} · strona ${side} · ${kind === "reaction" ? "reakcja" : "manewr"}`,
      values: [baseUse?.count ?? 0, variantUse?.count ?? 0],
      contribution: fight => fight.maneuverUses.find(other =>
        other.side === side && other.kind === kind && other.name === name)?.count ?? 0,
    });
  }
  return rows.sort((a, b) =>
    (b.values[0] + b.values[1]) - (a.values[0] + a.values[1]) || a.label.localeCompare(b.label, "pl-PL"));
}

function matchingSeeds(
  pairs: PairedComparisonResult["pairs"],
  contribution: ChartRow["contribution"],
): [number | undefined, number | undefined]
{
  const select = (index: number) =>
  {
    let candidate: number | undefined;
    let bestRank = 0;
    for (const pair of pairs)
    {
      const current = contribution(index === 0 ? pair.baseline : pair.variant);
      const other = contribution(index === 0 ? pair.variant : pair.baseline);
      // Prefer a fight that contributes to this bar and shows the measured change.
      const rank = current > 0
        ? (current !== other ? 4 : pair.difference ? 3 : 1)
        : 0;
      if (rank <= bestRank) continue;
      candidate = pair.seed;
      bestRank = rank;
      if (rank === 4) break;
    }
    return candidate;
  };
  return [select(0), select(1)];
}

type ChartPanelProps = {
  title: string;
  description?: string;
  rows: ChartRow[];
  labels: ComparisonResultsProps["labels"];
  pairs: PairedComparisonResult["pairs"];
  empty?: string;
  format?: (value: number) => string;
  onChooseSeed: (seed: number) => void;
};

function ChartPanel({
  title, description, rows, labels, pairs, empty, format = value => number.format(value), onChooseSeed,
}: ChartPanelProps)
{
  const titleId = useId();
  const max = Math.max(1, ...rows.flatMap(row => row.values));

  return (
    <Card role="group" aria-labelledby={titleId} className="gap-3 px-3 py-4 sm:px-4">
      <header>
        <h4 id={titleId} className="font-semibold">{title}</h4>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </header>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
      <ul className="min-w-0 divide-y">
        {rows.map(row =>
        {
          const seeds = matchingSeeds(pairs, row.contribution);
          const delta = row.values[1] - row.values[0];
          return (
            <li key={row.label} className="space-y-1 py-2 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm">
                <span className="min-w-0 font-medium">{row.label}</span>
                {delta !== 0 && <span className="text-xs tabular-nums text-muted-foreground">Zmiana {signed.format(delta)}</span>}
              </div>
              {row.values.map((value, index) =>
              {
                const seed = seeds[index];
                const valueLabel = format(value);
                const content = (
                  <>
                    <span className="text-xs">{seriesNames[index]}</span>
                    <span aria-hidden="true" className="h-2 w-full min-w-0 overflow-hidden rounded-full bg-muted">
                      <span className={cn("block h-full rounded-full", seriesColors[index])} style={{ width: `${value / max * 100}%` }} />
                    </span>
                    <span className="text-right text-xs font-medium tabular-nums">{valueLabel}</span>
                  </>
                );
                const barClass = "grid min-h-8 w-full grid-cols-[3.25rem_minmax(0,1fr)_min(43%,6rem)] items-center gap-1.5 rounded px-1.5 text-left sm:gap-2";
                return seed === undefined ? (
                  <div key={index} className={barClass}>{content}</div>
                ) : (
                  <button
                    key={index}
                    type="button"
                    className={cn(barClass, "cursor-pointer hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring")}
                    aria-label={`${row.label} · ${seriesNames[index]} · ${labels[index]} · ${valueLabel} · Otwórz powtórkę ziarna ${seed}`}
                    onClick={() => onChooseSeed(seed)}
                  >
                    {content}
                  </button>
                );
              })}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
