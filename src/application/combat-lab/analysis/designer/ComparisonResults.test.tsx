import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import * as comparison from "@/domain/combat-lab/analysis/designer/pairedComparison";
import { abilitySeries } from "@/domain/combat-lab/analysis/abilitySeries";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { trickRanks } from "@/domain/combat-lab/engine/trickRules";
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

  it.each([{ barrier: 60, hpLost: 0 }, { barrier: 0, hpLost: 25 }])(
    "links the decisive Feint through Trick Kick and a reroll to a single hit (barrier $barrier)",
    async ({ barrier, hpLost }) =>
    {
      const user = userEvent.setup();
      const rank = trickRanks.find(r => r.rule === "cunningTurn" && r.grade === 2)!;
      const turn = duelManeuver({
        ...rank, id: "turn", price: 4, tags: [...rank.tags], structuredRequirements: [...(rank.structuredRequirements ?? [])],
        cost: { castTime: rank.castTime }, hardRequirements: [], effects: [],
      });
      const feint: ManeuverDefinition = { ...turn, id: "feint", name: "Finta", grade: 1, warrior: "feint" };
      const kick: ManeuverDefinition = {
        ...feint, id: "kick", name: "Podstępne Kopnięcie", warrior: "trickKick",
        castTime: "Natychmiastowa", cost: { castTime: "Natychmiastowa" },
      };
      const precise: ManeuverDefinition = {
        ...kick, id: "precise", name: "Precyzyjny Cios", grade: 2, warrior: "preciseStrike",
        castTime: "Nadnatychmiastowa", cost: { castTime: "Nadnatychmiastowa" },
      };
      const maneuvers = [turn, feint, kick, precise];
      const config: SavedSimulationConfiguration = {
        ...baseline, seedStart: 3, count: 1,
        a: makeSnapshot("A", { maneuvers, maxHp: 100, initiativeValue: 10 }),
        b: makeSnapshot("B", { maxHp: 50, barrier }),
        policyA: { name: "scripted", sequence: maneuvers.map(m => m.name) }, policyB: { name: "basicAttack" },
      };
      const series = abilitySeries(config.a, config.b);
      const result = comparison.comparePairedFights(config, config, ({ variant }) => series.add(variant));
      render(<ComparisonResults baseline={config} variant={config} result={result} labels={labels}
        evidence={{ baseline: series.rows(), variant: series.rows() }} />);

      await user.click(screen.getByText("Które zdolności zadziałały?"));
      await user.type(screen.getByLabelText("Nazwa zdolności"), turn.name);
      await user.click(screen.getByRole("button", { name: "Potwierdzony efekt · pokaż ziarno 3" }));
      const receipt = screen.getByRole("region", { name: "Wybrane zdarzenie zdolności" });
      expect(receipt).toHaveTextContent("wynik testu wyniósłby 3 do 4.");
      expect(receipt).toHaveTextContent(`Utrata PŻ celu po całym ataku · ${hpLost}.`);
    },
  );

  it("reports the Aegis defense and cost with no confirmed damage effect", async () =>
  {
    const user = userEvent.setup();
    const aegis: ManeuverDefinition = {
      id: "aegis", name: "Diabelska Egida", grade: 1, description: "", price: 12, tags: [], cooldown: 1,
      castTime: "Natychmiastowa", cost: { castTime: "Natychmiastowa", essence: 10 },
      hardRequirements: [], effects: [], warrior: "devilAegis",
    };
    const configuration = { ...baseline, a: { ...baseline.a, startingResources: { essence: 10 }, maneuvers: [aegis] } };
    const series = abilitySeries(configuration.a, configuration.b);
    series.add({ seed: 7, schemaVersion: 1, events: [
      { kind: "reaction", actorId: configuration.a.id, targetId: configuration.b.id,
        maneuverId: aegis.id, maneuverName: aegis.name, devilAegis: { immunity: 1, costEssence: 10, remainingEssence: 0 } },
    ] });
    const result = comparison.comparePairedFights(configuration, configuration);
    render(<ComparisonResults baseline={configuration} variant={configuration} result={result} labels={labels}
      evidence={{ baseline: series.rows(), variant: series.rows() }} />);

    await user.click(screen.getByText("Które zdolności zadziałały?"));
    expect(screen.getByText("Walki z efektem · 0 / 2")).toBeVisible();
    expect(screen.getByText("zmiana puli obrony 1 · koszt 1")).toBeVisible();
    expect(screen.getByText("Zwiększono Niewrażliwość na jeden atak.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Zmiana puli obrony · pokaż ziarno 7" })).toBeVisible();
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
