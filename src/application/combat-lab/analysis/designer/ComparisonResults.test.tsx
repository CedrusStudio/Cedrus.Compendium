import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import * as comparison from "@/domain/combat-lab/analysis/designer/pairedComparison";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { ComparisonResults } from "./ComparisonResults";

const baseline: SavedSimulationConfiguration = {
  a: makeSnapshot("A", { maxHp: 40 }),
  b: makeSnapshot("B", { maxHp: 50 }),
  count: 2,
  seedStart: 7,
  maxRounds: 2,
  rulesVersion: COMBAT_RULES_VERSION,
};
const labels = ["Próba kontrolna", "Podwyższone PŻ"] as const;

describe("ComparisonResults", () =>
{
  it("opens a matching seed from the chart by keyboard and shows numeric differences behind the same description", async () =>
  {
    const user = userEvent.setup();
    const variant = { ...baseline, a: { ...baseline.a, maxHp: 75 } };
    const result = comparison.comparePairedFights(baseline, variant);
    render(<ComparisonResults baseline={baseline} variant={variant} result={result} labels={labels} />);

    const outcomes = screen.getByRole("group", { name: "Rozstrzygnięcia" });
    expect(within(outcomes).getByText("A eliminuje B")).toBeInTheDocument();
    expect(within(outcomes).getByText("Przewaga PŻ strony A przy limicie rund")).toBeInTheDocument();
    expect(within(outcomes).getByText("Remis PŻ przy limicie rund")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Utrata PŻ" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Utrata tur" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Użycie manewrów i reakcji" })).toBeInTheDocument();

    const rounds = screen.getByRole("group", { name: "Rozkład długości walk" });
    const firstVariantBar = within(rounds).getAllByRole("button", { name: /Wariant.*Otwórz powtórkę/ })[0]!;
    firstVariantBar.focus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("heading", { name: "Powtórka porównawcza" })).toHaveFocus();
    expect(screen.getByRole("combobox", { name: "Ziarno pojedynku" })).toHaveValue("7");
    expect(screen.getByText("Pierwsza różnica w zdarzeniu 1.")).toBeInTheDocument();
    expect(screen.getAllByText(/Początek walki/)).toHaveLength(2);
    expect(screen.getByText(/Maksymalne PŻ/)).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByText("75")).toBeInTheDocument();
    expect(screen.getAllByText(/Zdarzenie 2/)).toHaveLength(2);
  });

  it("can open any seed and states when there is no differing event", async () =>
  {
    const user = userEvent.setup();
    const result = comparison.comparePairedFights(baseline, baseline);
    render(<ComparisonResults baseline={baseline} variant={baseline} result={result} labels={labels} />);

    const seeds = screen.getByRole("combobox", { name: "Ziarno pojedynku" });
    await user.selectOptions(seeds, "8");

    expect(seeds).toHaveValue("8");
    expect(screen.getByText("Przebiegi dla tego ziarna są identyczne.")).toBeInTheDocument();
  });

  it("shows a clear placeholder when the shorter log has no event at the difference", async () =>
  {
    const user = userEvent.setup();
    const result = comparison.comparePairedFights(baseline, baseline);
    const shorter: CombatLog = { seed: 7, schemaVersion: 1, events: [{ kind: "roundStart", round: 1 }] };
    const longer: CombatLog = {
      ...shorter,
      events: [...shorter.events, { kind: "combatEnd", reason: "timeout", rounds: 1, winnerId: null }],
    };
    const replay = vi.spyOn(comparison, "reproducePairedFight").mockReturnValue({
      baseline: shorter,
      variant: longer,
      difference: { index: 1, baselineKind: null, variantKind: "combatEnd" },
    });

    try
    {
      render(<ComparisonResults baseline={baseline} variant={baseline} result={result} labels={labels} />);
      await user.selectOptions(screen.getByRole("combobox", { name: "Ziarno pojedynku" }), "7");

      expect(screen.getByText("Pierwsza różnica w zdarzeniu 2.")).toBeInTheDocument();
      expect(screen.getByText("Brak zdarzenia. Dziennik tej próby już się zakończył.")).toBeInTheDocument();
      expect(screen.getByText(/Koniec walki/)).toBeInTheDocument();
    }
    finally
    {
      replay.mockRestore();
    }
  });
});
