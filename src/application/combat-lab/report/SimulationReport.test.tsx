import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import type { SimulationSummary } from "@/domain/combat-lab/simulation/RawResult";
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
  it("uses fights for the outcome rows and eliminated combatants for death causes", () => {
    render(<SimulationSummaryView summary={summary} nameA="A" nameB="B" idA="a" idB="b" />);

    expect(screen.getByText("Limity rund: 3 / 5 walk")).toBeVisible();
    expect(screen.getByText("Zwycięstwa punktowe po limicie: 2 / 5 walk")).toBeVisible();
    expect(screen.getByText("Remisy: 2 / 5 walk")).toBeVisible();
    expect(screen.getByText("Walki zakończone eliminacją: 2 / 5 walk")).toBeVisible();
    expect(screen.getByText("broń: 2 / 3")).toBeVisible();
    expect(screen.getByText("Zgony: 3")).toBeVisible();
    expect(screen.getByText("Riposta · strona B · reakcja: 1")).toBeVisible();
  });

  it("omits unverified death statistics and side win rates in a legacy report", () => {
    response.data = {
      name: "Zapis historyczny",
      configuration: { a, b: { ...b, id: a.id }, count: 5, seedStart: 1 },
      result: { ...summary, eliminationCount: undefined, deathCauses: { weapon: 5 }, maneuverUses: undefined },
    };
    render(<SimulationReport id="legacy" />);

    expect(screen.getByText("Zgony: 3")).toBeVisible();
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
