"use client";

/**
 * Printable report for a saved simulation run. Decision examples are
 * reproduced from the first stored seed. The "Drukuj / Zapisz PDF" button triggers the browser print dialog
 * (Save as PDF); it hides itself in print via Tailwind's `print:` variant — so
 * PDF export needs no extra dependency.
 */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import combatLabClient, { type SavedSimulationDto } from "@/infrastructure/clients/combatLabClient";
import { useApiKey } from "@/common/hooks/useApiKey";
import { selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { SimulationSummary } from "@/domain/combat-lab/simulation/RawResult";
import { ManeuverBreakdown } from "./ManeuverBreakdown";
import { OutcomeBreakdown } from "./OutcomeBreakdown";
import { sharedCombatantIdNoticePl } from "@/domain/combat-lab/i18n/labels";
import { COMBAT_RULES_VERSION, DUEL_13_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { canReplay, reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { buildReplayFrames } from "@/domain/combat-lab/replay/buildReplayFrames";
import { StrategySummary } from "./StrategySummary";
import { RuleCoverage } from "./RuleCoverage";
import { formatSnapshotAttack, SnapshotPerks } from "../builder/SnapshotAttack";
import { Button } from "@/common/components/ui/button";

// The standalone report route opens without the Combat Lab tabs.
loadPlugins();

export function SimulationReport({ id }: { id: string })
{
  const { apiKey } = useApiKey();
  const { data, isLoading, error } = useQuery<SavedSimulationDto>({
    queryKey: ["combat-lab-simulation", id, apiKey ?? ""],
    queryFn: () => combatLabClient.getSimulation(id),
    staleTime: 5_000,
  });

  const configuration = data?.configuration;
  const examples = useMemo(() => decisionExamples(configuration), [configuration]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Wczytywanie raportu…</p>;
  if (error || !data || !configuration) return <p className="text-sm text-destructive">Nie udało się wczytać raportu.</p>;

  const { result } = data;
  const rulesVersion = "rulesVersion" in configuration && typeof configuration.rulesVersion === "string"
    ? configuration.rulesVersion
    : undefined;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-bold">Raport symulacji</h1>
        <Button onClick={() => window.print()}>Drukuj / Zapisz PDF</Button>
      </div>

      <div className="rounded border p-6 print:border-0 print:p-0">
        <header className="mb-4 border-b pb-3">
          <h2 className="text-xl font-semibold">{data.name}</h2>
          <p className="text-sm text-muted-foreground">
            {configuration.a.name} vs {configuration.b.name} · {configuration.count} walk · wygenerowano {new Date().toLocaleString("pl-PL")}
          </p>
        </header>

        <section className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
          <CombatantCard label="Combatant A" snapshot={configuration.a} opponent={configuration.b} />
          <CombatantCard label="Combatant B" snapshot={configuration.b} opponent={configuration.a} />
        </section>

        <section className="mb-4">
          <h3 className="mb-2 font-semibold">Parametry</h3>
          <ul className="text-sm text-muted-foreground">
            <li>Liczba walk: {configuration.count} (seed od {configuration.seedStart})</li>
            {rulesVersion && <li>Wersja reguł: {rulesVersion}</li>}
            {configuration.maxRounds && <li>Limit rund: {configuration.maxRounds}</li>}
            {configuration.distanceST !== undefined && <li>ST odległości: {configuration.distanceST}</li>}
          </ul>
        </section>

        <div className="mb-4"><StrategySummary configuration={configuration} /></div>

        {examples.length > 0 && (
          <section className="mb-4">
            <h3 className="mb-2 font-semibold">Przykładowe decyzje · ziarno {configuration.seedStart}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm [overflow-wrap:anywhere]">
              {examples.map(entry => <li key={entry.index}>Runda {entry.round} · {entry.label}</li>)}
            </ul>
          </section>
        )}

        <SummarySection summary={result} a={configuration.a} b={configuration.b} />
      </div>
    </div>
  );
}

function decisionExamples(configuration: SavedSimulationConfiguration | undefined)
{
  if (!configuration || (configuration.rulesVersion !== COMBAT_RULES_VERSION &&
    configuration.rulesVersion !== DUEL_13_RULES_VERSION) || !canReplay(configuration)) return [];
  try {
    const frames = buildReplayFrames(reproduceFight(configuration, configuration.seedStart));
    const choice = frames.find(entry => entry.event.kind === "decision" && !entry.event.declined);
    const decline = frames.find(entry => entry.event.kind === "decision" && entry.event.declined && !entry.event.unavailable);
    return [choice, decline].filter(entry => entry !== undefined).sort((a, b) => a.index - b.index);
  } catch {
    // Older or malformed snapshots can still display their stored summary.
    return [];
  }
}

function CombatantCard({ label, snapshot, opponent }: { label: string; snapshot: CombatantSnapshot; opponent: CombatantSnapshot })
{
  const offense = selectDefaultOffense(snapshot);
  return (
    <div className="rounded border p-3 text-sm">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-semibold">{snapshot.name}</div>
      <div>HP: {snapshot.maxHp}{snapshot.barrier > 0 ? ` (+${snapshot.barrier} bariery)` : ""}</div>
      <div>Atak: {offense ? formatSnapshotAttack(offense) : "—"} · {snapshot.attackKind}</div>
      <SnapshotPerks snapshot={snapshot} />
      <RuleCoverage snapshot={snapshot} opponent={opponent} />
      {!!snapshot.criticalReduction && <p className="text-xs">Redukcja obrażeń krytycznych {snapshot.criticalReduction} na trafienie</p>}
      <div>Manewry: {snapshot.maneuvers.length}</div>
    </div>
  );
}

function SummarySection({ summary, a, b }: { summary: SimulationSummary; a: CombatantSnapshot; b: CombatantSnapshot })
{
  const pct = (v: number | undefined) => `${((v ?? 0) * 100).toFixed(1)}%`;

  // Winner/loser of the whole series: higher Win Rate wins. Equal rates → no
  // decisive winner (the run was a wash).
  const rateA = summary.winRates[a.id] ?? 0;
  const rateB = summary.winRates[b.id] ?? 0;
  const hasDistinctSides = a.id !== b.id;
  const decisive = hasDistinctSides && rateA !== rateB;
  const winner = decisive ? (rateA > rateB ? a : b) : null;
  const loser = decisive ? (rateA > rateB ? b : a) : null;

  return (
    <section>
      <h3 className="mb-2 font-semibold">Wyniki</h3>
      {!hasDistinctSides && <p className="mb-2 text-sm text-muted-foreground">{sharedCombatantIdNoticePl}</p>}
      <table className="mb-4 block w-full table-fixed text-sm [overflow-wrap:anywhere] sm:table print:table">
        <tbody className="block sm:table-row-group print:table-row-group">
          {hasDistinctSides && (
            <>
              <MetricRow
                label="Zwycięzca serii"
                value={winner ? `${winner.name} (${winner.id})` : "nierozstrzygnięte"}
              />
              <MetricRow
                label="Przegrany serii"
                value={loser ? `${loser.name} (${loser.id})` : "nierozstrzygnięte"}
              />
              <MetricRow label={`Win Rate — ${a.name}`} value={pct(summary.winRates[a.id])} />
              <MetricRow label={`Win Rate — ${b.name}`} value={pct(summary.winRates[b.id])} />
            </>
          )}
          <MetricRow label="Śr. liczba rund" value={summary.averageRounds.toFixed(1)} />
          {hasDistinctSides && <MetricRow label="Śr. HP zwycięzcy" value={summary.averageWinnerHp.toFixed(1)} />}
          <MetricRow label="Najczęstszy manewr" value={summary.mostUsedManeuver ?? "—"} />
        </tbody>
      </table>

      <OutcomeBreakdown summary={summary} sides={[a, b]} />
      {hasDistinctSides && <ManeuverBreakdown uses={summary.maneuverUses} />}
    </section>
  );
}

function MetricRow({ label, value }: { label: string; value: string })
{
  return (
    <tr className="flex flex-col gap-1 border-b py-2 sm:table-row sm:py-0 print:table-row">
      <td className="py-1 pr-4">{label}</td>
      <td className="py-1 font-semibold tabular-nums sm:text-right print:text-right">{value}</td>
    </tr>
  );
}
