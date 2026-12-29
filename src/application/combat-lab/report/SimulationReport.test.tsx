import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { designerExamples } from "@/domain/combat-lab/analysis/designer/examples";
import { makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import type { RawResult, SimulationSummary } from "@/domain/combat-lab/simulation/RawResult";
import { aggregateResults } from "@/domain/combat-lab/simulation/aggregateResults";
import { StatisticsDashboard } from "@/application/combat-lab/analysis/StatisticsDashboard";
import { SimulationSummaryView } from "@/application/combat-lab/runner/SimulationSummaryView";
import { SimulationReport } from "./SimulationReport";

const response = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => response }));
vi.mock("@/common/hooks/useApiKey", () => ({ useApiKey: () => ({ apiKey: "" }) }));
vi.mock("@/infrastructure/clients/combatLabClient", () => ({ default: {} }));

const summary: SimulationSummary = {
  count: 5, winRates: { a: 0.6, b: 0 }, draws: 2, averageRounds: 4, averageWinnerHp: 3,
  reasons: { timeout: 3, knockout: 1, lethal: 0, draw: 1 },
  eliminationCount: 3, deathCauses: { weapon: 2, ability: 1 },
  maneuverUsage: { Riposta: 1 }, mostUsedManeuver: "Riposta",
  maneuverUses: [{ side: "B", kind: "reaction", name: "Riposta", count: 1 }],
  schemaVersion: 1,
};
const a = makeSnapshot("a");
const b = makeSnapshot("b");

afterEach(cleanup);

describe("Combat Lab result presentation", () => {
  it("distinguishes per-side knockout wins, point wins and draws", () => {
    const base: RawResult = { seed: 1, rounds: 2, winnerId: "a", reason: "knockout", winnerRemainingHp: 1,
      deathCause: "weapon", maneuverUsage: {}, schemaVersion: 1 };
    const counted = aggregateResults([base, { ...base, reason: "timeout" }, { ...base, reason: "lethal", winnerId: "b" },
      { ...base, reason: "timeout", winnerId: null, winnerRemainingHp: null }]);
    expect(counted.winsByMethod).toEqual({ a: { elimination: 1, points: 1 }, b: { elimination: 1, points: 0 } });
    expect(counted.winRates).toEqual({ a: 0.5, b: 0.25 });
    render(<SimulationSummaryView summary={counted} nameA="A" nameB="B" idA="a" idB="b" />);
    expect(screen.getByText("Przez eliminację 1 · na punkty 1")).toBeVisible();
    expect(screen.getByText("Przez eliminację 1 · na punkty 0")).toBeVisible();
  });

  it.each(["duel-13", "duel-14", "duel-15", "duel-16", "duel-17", "duel-18", "duel-19", "duel-20", "duel-21", "duel-22", "duel-23", "duel-24", "duel-25", "duel-26", "duel-27"])("keeps decision examples on %s reports", rulesVersion => {
    const [fighter, opponent] = designerExamples();
    response.data = {
      name: "Decyzje W14", configuration: { a: fighter, b: opponent, count: 5, seedStart: 1, rulesVersion,
        policyA: { name: "balanced" }, policyB: { name: "scripted", sequence: ["Raz", "Dwa"] } },
      result: summary,
    };
    render(<SimulationReport id="frozen-decisions" />);
    expect(screen.getByText("Przykładowe decyzje · ziarno 1")).toBeVisible();
    expect(screen.queryByText("Historyczna sekwencja manewrów")).not.toBeInTheDocument();
  });

  it("warns about the missing cursor without inventing method totals for an old batch", () => {
    response.data = {
      name: "Dawne reguły", configuration: { a, b, count: 5, seedStart: 1, rulesVersion: "duel-12",
        policyA: { name: "scripted", sequence: ["Pierwszy", "Drugi"] } },
      result: summary,
    };
    render(<SimulationReport id="old-sequence" />);
    expect(screen.getByText("Historyczna sekwencja manewrów")).toBeVisible();
    expect(screen.queryByLabelText("Wygrane według strony")).not.toBeInTheDocument();
  });

  it("uses fights for the outcome rows and eliminated combatants for elimination causes", () => {
    render(<SimulationSummaryView summary={summary} nameA="A" nameB="B" idA="a" idB="b" />);

    expect(screen.getByText("Limity rund: 3 / 5 walk")).toBeVisible();
    expect(screen.getByText("Zwycięstwa punktowe po limicie: 2 / 5 walk")).toBeVisible();
    expect(screen.getByText("Remisy: 2 / 5 walk")).toBeVisible();
    expect(screen.getByText("Walki zakończone eliminacją: 2 / 5 walk")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Przyczyny eliminacji" })).toBeVisible();
    expect(screen.getByText("broń: 2 / 3")).toBeVisible();
    expect(screen.getByText("zdolność: 1 / 3")).toBeVisible();
    expect(screen.getByText("Wyeliminowani uczestnicy: 3")).toBeVisible();
    expect(screen.getByText("Riposta · strona B · reakcja: 1")).toBeVisible();
  });

  it("shows outcomes and reactions once with both histograms visible", () => {
    const results: RawResult[] = [{
      seed: 1, schemaVersion: 1, winnerId: "a", reason: "knockout", rounds: 2, winnerRemainingHp: 3,
      deathCause: "ability", eliminationCauses: ["ability"],
      maneuverUsage: { Riposta: 1 }, maneuverUses: summary.maneuverUses,
    }];
    render(
      <>
        <SimulationSummaryView summary={aggregateResults(results)} nameA="A" nameB="B" idA="a" idB="b" />
        <StatisticsDashboard results={results} />
      </>,
    );

    expect(screen.getByText("Długość walk (rundy)")).toBeVisible();
    expect(screen.getByText("HP zwycięzcy")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Przyczyny eliminacji" })).toBeVisible();
    expect(screen.getByText("Riposta · strona B · reakcja: 1")).toBeVisible();
  });

  it("omits unverified elimination causes and side win rates in a legacy report", () => {
    response.data = {
      name: "Zapis historyczny",
      configuration: { a, b: { ...b, id: a.id }, count: 5, seedStart: 1 },
      result: { ...summary, eliminationCount: undefined, deathCauses: { weapon: 5 }, maneuverUses: undefined },
    };
    render(<SimulationReport id="legacy" />);

    expect(screen.getByText("Wyeliminowani uczestnicy: 3")).toBeVisible();
    expect(screen.getByText("Przyczyny niedostępne dla tego zapisu.")).toBeVisible();
    expect(screen.queryByText(/broń:/)).not.toBeInTheDocument();
    expect(screen.getByText(/Wspólny identyfikator postaci/)).toBeVisible();
    expect(screen.queryByText(/Win Rate|Zwycięzca serii|Przegrany serii/)).not.toBeInTheDocument();
  });

  it("prints the available rules version and distinct win rates", () => {
    response.data = {
      name: "Zapis bieżący", configuration: { a, b, count: 5, seedStart: 1, rulesVersion: "combat-lab-v2" },
      result: summary,
    };
    render(<SimulationReport id="current" />);

    expect(screen.getByText("Wersja reguł: combat-lab-v2")).toBeVisible();
    expect(screen.getByText("60.0%")).toBeVisible();
    expect(screen.getByText("0.0%")).toBeVisible();
  });
});
