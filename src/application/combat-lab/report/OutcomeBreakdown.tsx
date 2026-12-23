import type { SimulationSummary } from "@/domain/combat-lab/simulation/RawResult";
import { deathCauseLabelsPl } from "@/domain/combat-lab/i18n/labels";

type OutcomeSummary = Pick<SimulationSummary, "count" | "draws" | "reasons" | "deathCauses" | "eliminationCount" | "winsByMethod">;

type Side = { id: string; name: string };

export function OutcomeBreakdown({ summary, sides }: { summary: OutcomeSummary; sides?: [Side, Side] })
{
  const { count, draws, reasons, eliminationCount } = summary;
  // In 1v1, the engine uses "draw" when both combatants are eliminated
  // and "timeout" for both point wins and ties at the round cap.
  const singleEliminationFights = reasons.knockout + reasons.lethal;
  const pointWins = reasons.timeout - (draws - reasons.draw);
  const eliminatedCount = eliminationCount ?? singleEliminationFights + 2 * reasons.draw;
  const causes = eliminationCount === undefined
    ? []
    : Object.entries(summary.deathCauses).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  return (
    <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 print:grid-cols-2">
      <section>
        <h4 className="mb-1 font-medium">Sposób zakończenia</h4>
        <ul className="text-muted-foreground">
          <li>Limity rund: {reasons.timeout} / {count} walk</li>
          <li>Zwycięstwa punktowe po limicie: {pointWins} / {count} walk</li>
          <li>Remisy: {draws} / {count} walk</li>
          <li>Walki zakończone eliminacją: {singleEliminationFights + reasons.draw} / {count} walk</li>
        </ul>
        <p className="mt-1 text-muted-foreground">Po limicie decyduje liczba pozostałych HP.</p>
        {sides && sides[0].id !== sides[1].id && summary.winsByMethod && (
          <ul aria-label="Wygrane według strony" className="mt-2 space-y-1 [overflow-wrap:anywhere]">
            {sides.map(({ id, name }, index) => {
              const wins = summary.winsByMethod?.[id];
              return (
                <li key={id}>
                  <strong>{index === 0 ? "A" : "B"} · {name}</strong>
                  <div>Przez eliminację {wins?.elimination ?? 0} · na punkty {wins?.points ?? 0}</div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section>
        <h4 className="mb-1 font-medium">Przyczyny eliminacji</h4>
        <p className="text-muted-foreground">Wyeliminowani uczestnicy: {eliminatedCount}</p>
        {causes.length > 0 && (
          <ul className="text-muted-foreground">
            {causes.map(([cause, uses]) => (
              <li key={cause}>
                {deathCauseLabelsPl[cause as keyof typeof deathCauseLabelsPl] ?? cause}: {uses} / {eliminatedCount}
              </li>
            ))}
          </ul>
        )}
        {eliminatedCount > 0 && eliminationCount === undefined && (
          <p className="text-muted-foreground">Przyczyny niedostępne dla tego zapisu.</p>
        )}
      </section>
    </div>
  );
}
