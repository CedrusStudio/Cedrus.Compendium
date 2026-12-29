import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AbilityTotal } from "@/domain/combat-lab/analysis/abilitySeries";
import { designerExamples } from "@/domain/combat-lab/analysis/designer/examples";
import { runStudy } from "@/domain/combat-lab/analysis/designer/study";
import { PriceReview } from "./PriceReview";

const [subject, opponent] = designerExamples();
const [first, second] = subject.maneuvers;
const example = runStudy({
  source: "examples", subject, opponent, policyA: "balanced", policyB: "balanced",
  seedStart: 15001, count: 10, maxRounds: 8,
  change: { kind: "maneuvers", firstId: first.id, secondId: second.id },
});

function evidenceFor(move: typeof first, counts: Partial<AbilityTotal> = {}): AbilityTotal
{
  return {
    kind: "maneuver", combatantId: subject.id, id: move.id, name: move.name, grade: move.grade,
    declarations: 5, declaredFights: 4, activeFights: 0, capacityFights: 0, decisiveContestFights: 0, costFights: 0,
    effectFights: 4, failedFights: 0, interruptedFights: 0, limitedFights: 0, ...counts,
  };
}

function trial(winsA: [number, number], winsB: [number, number])
{
  const study = structuredClone(example);
  study.controlWins = 1;
  study.reversed = { baselineWins: winsB[0], variantWins: winsB[1], controlWins: 3 };
  study.comparison.baseline.outcomes.eliminationWin = winsA[0];
  study.comparison.variant.outcomes.eliminationWin = winsA[1];
  study.evidence = { baseline: [evidenceFor(first)], variant: [evidenceFor(second)] };
  return study;
}

describe("PriceReview", () =>
{
  it("uses each seat's own control and warns when the maneuver ranking reverses", () =>
  {
    const study = trial([6, 4], [4, 8]);
    render(<PriceReview study={study} price="2" setPrice={vi.fn()} invalid={false} />);

    expect(screen.getByText(/Bez obu manewrów · miejsce A 1 z 10 · miejsce B 3 z 10/)).toBeInTheDocument();
    const firstMove = within(screen.getByRole("group", { name: first.name }));
    expect(firstMove.getByText("Miejsce A · 6 z 10 wygranych")).toBeInTheDocument();
    expect(firstMove.getByText("Miejsce B · 4 z 10 wygranych")).toBeInTheDocument();
    expect(firstMove.getByText("+50 p.p. względem walk bez obu · +25 p.p. na jednostkę ceny")).toBeInTheDocument();
    expect(firstMove.getByText("+10 p.p. względem walk bez obu · +5 p.p. na jednostkę ceny")).toBeInTheDocument();
    const secondMove = within(screen.getByRole("group", { name: second.name }));
    expect(secondMove.getByText("Miejsce A · 4 z 10 wygranych")).toBeInTheDocument();
    expect(secondMove.getByText("Miejsce B · 8 z 10 wygranych")).toBeInTheDocument();
    expect(screen.getByText("Ocena ceny nierozstrzygnięta")).toBeInTheDocument();
    expect(screen.getByText(/Kolejność manewrów.*odwraca się po zamianie miejsc/)).toBeInTheDocument();
  });

  it("identifies zero-use and capacity-only moves by subject, arm and maneuver ID", () =>
  {
    const study = trial([6, 1], [3, 3]);
    study.evidence.baseline = [evidenceFor(first, { combatantId: opponent.id }), evidenceFor(second)];
    study.evidence.variant = [evidenceFor(second, { effectFights: 0, capacityFights: 3 })];
    render(<PriceReview study={study} price="2" setPrice={vi.fn()} invalid={false} />);

    const firstMove = within(screen.getByRole("group", { name: first.name }));
    expect(firstMove.getByText("Deklaracje i reakcje · 0")).toBeInTheDocument();
    expect(firstMove.getByText(/Brak użyć/)).toBeInTheDocument();
    expect(firstMove.getByText(/Dodatni zysk względem próby bez obu znika po zamianie miejsc/)).toBeInTheDocument();
    expect(screen.getByText(/Przewaga jednego manewru nad drugim znika po zamianie miejsc/)).toBeInTheDocument();
    const secondMove = within(screen.getByRole("group", { name: second.name }));
    expect(secondMove.getByText("Deklaracje i reakcje · 5")).toBeInTheDocument();
    expect(secondMove.getByText("Walki z potwierdzonym efektem · 0")).toBeInTheDocument();
    expect(secondMove.getByText("Walki ze zwiększoną pulą obrony · 3")).toBeInTheDocument();
    expect(secondMove.getByText(/Do oceny, ile obrażeń zatrzymała, potrzebny jest ślad rozliczenia/)).toBeInTheDocument();
  });

  it("distinguishes a queued Artifice bonus from defense capacity", () =>
  {
    const study = trial([6, 4], [6, 4]);
    study.evidence.baseline = [evidenceFor(first, { effectFights: 0, capacityFights: 3, capacityDetail: "artifice-bonus-queued" })];
    render(<PriceReview study={study} price="2" setPrice={vi.fn()} invalid={false} />);
    const move = within(screen.getByRole("group", { name: first.name }));
    expect(move.getByText("Premia do Fortelu · liczba walk · 3")).toBeInTheDocument();
    expect(move.getByText(/potwierdza przygotowanie efektu/)).toBeInTheDocument();
    expect(move.queryByText(/pulę obrony/)).toBeNull();
  });

  it("warns about an unresolved trace even when the ranking stays the same", () =>
  {
    const study = trial([6, 4], [6, 4]);
    study.evidence.baseline = [evidenceFor(first, { effectFights: 0, limitedFights: 2 })];
    render(<PriceReview study={study} price="2" setPrice={vi.fn()} invalid={false} />);

    const firstMove = within(screen.getByRole("group", { name: first.name }));
    expect(firstMove.getByText("Walki z częściowym śladem · 2")).toBeInTheDocument();
    expect(firstMove.getByText(/Efekt prób pozostaje niepotwierdzony/)).toBeInTheDocument();
    expect(screen.getByText("Ocena ceny nierozstrzygnięta")).toBeInTheDocument();
    expect(screen.queryByText(/odwraca się po zamianie miejsc/)).toBeNull();
  });

  it("only updates the trial-cost ratios and displays an undefined ratio at zero", () =>
  {
    const study = trial([6, 4], [6, 4]);
    const setPrice = vi.fn();
    const { rerender } = render(<PriceReview study={study} price="2" setPrice={setPrice} invalid={false} />);

    expect(screen.queryByText("Ocena ceny nierozstrzygnięta")).toBeNull();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Próbna cena drugiego manewru" }), { target: { value: "3" } });
    expect(setPrice).toHaveBeenLastCalledWith("3");
    rerender(<PriceReview study={study} price="3" setPrice={setPrice} invalid={false} />);
    expect(screen.getByRole("status")).toHaveTextContent("miejsce A +10 p.p. na jednostkę ceny · miejsce B +3,33 p.p. na jednostkę ceny");
    expect(screen.getByText("Miejsce A · 4 z 10 wygranych")).toBeInTheDocument();
    rerender(<PriceReview study={study} price="0" setPrice={setPrice} invalid={false} />);
    expect(screen.getByRole("status")).toHaveTextContent("brak ilorazu przy cenie 0");
  });
});
