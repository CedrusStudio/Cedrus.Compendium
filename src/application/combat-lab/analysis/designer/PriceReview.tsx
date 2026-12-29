import { capacityLabel, isDefenseCapacity } from "../../report/abilityLabels";
import { Input } from "@/ui/input";
import type { AbilityTotal } from "@/domain/combat-lab/analysis/abilitySeries";
import { priceEffect, type Study } from "@/domain/combat-lab/analysis/designer/study";

const signed = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

function formatRate(value: number | null): string
{
  return value === null ? "brak ilorazu przy cenie 0" : signed.format(value) + " p.p. na jednostkę ceny";
}

function seatRankingWarning(gapA: number, gapB: number): string | undefined
{
  if (gapA === 0 && gapB === 0) return "Oba manewry mają tyle samo wygranych w obu ustawieniach.";
  if (gapA === 0) return "Różnica między manewrami występuje tylko z miejsca B.";
  if (gapB === 0) return "Przewaga jednego manewru nad drugim znika po zamianie miejsc.";
  if (Math.sign(gapA) !== Math.sign(gapB)) return "Kolejność manewrów według liczby wygranych odwraca się po zamianie miejsc.";
}

function traceWarning(row: AbilityTotal | undefined): string | undefined
{
  if (!row?.declarations) return "Brak użyć. Sprawdź warunki użycia i strategię przed oceną ceny.";
  if (row.effectFights) return;
  if (row.capacityFights && !isDefenseCapacity(row.capacityDetail))
    return "Dziennik potwierdza przygotowanie efektu. Sprawdź w powtórce, czy został wykorzystany.";
  if (row.capacityFights)
    return "Dziennik potwierdza dostępną pulę obrony. Do oceny, ile obrażeń zatrzymała, potrzebny jest ślad rozliczenia.";
  return "Efekt prób pozostaje niepotwierdzony. Sprawdź częściowe ślady, niepowodzenia i przerwania przed oceną ceny.";
}

export function PriceReview({ study, price, setPrice, invalid }: {
  study: Study;
  price: string;
  setPrice: (price: string) => void;
  invalid: boolean;
})
{
  const { controlWins, control, comparison, labels, input, reversed, evidence } = study;
  if (!control || controlWins === undefined || reversed.controlWins === undefined || input.change.kind !== "maneuvers") return null;

  const controlB = reversed.controlWins;
  const moves = [{
    id: input.change.firstId, label: labels[0], winsA: comparison.baseline.outcomes.eliminationWin,
    winsB: reversed.baselineWins, evidence: evidence.baseline,
  }, {
    id: input.change.secondId, label: labels[1], winsA: comparison.variant.outcomes.eliminationWin,
    winsB: reversed.variantWins, evidence: evidence.variant,
  }].map(move => {
    const row = move.evidence.find(entry =>
      entry.kind === "maneuver" && entry.id === move.id && entry.combatantId === input.subject.id);
    const seats = [
      { name: "A", wins: move.winsA, control: controlWins },
      { name: "B", wins: move.winsB, control: controlB },
    ];
    const onlyA = move.winsA > controlWins && move.winsB <= controlB;
    const onlyB = move.winsB > controlB && move.winsA <= controlWins;
    const gainWarning = onlyA ? "Dodatni zysk względem próby bez obu znika po zamianie miejsc."
      : onlyB ? "Dodatni zysk względem próby bez obu występuje tylko z miejsca B." : undefined;
    return { ...move, row, seats, traceWarning: traceWarning(row), gainWarning };
  });
  const [first, second] = moves;
  const rankingWarning = seatRankingWarning(first.winsA - second.winsA, first.winsB - second.winsB);
  const inconclusive = rankingWarning || moves.some(move => move.traceWarning || move.gainWarning);

  return (
    <section aria-label="Wrażliwość na cenę" className="space-y-3 rounded-xl border p-4 text-sm">
      <h3 className="font-semibold">Ile daje zakup manewru?</h3>
      <p>Liczymy wygrane przez eliminację postaci <strong className="break-words">{input.subject.name}</strong> na miejscu A i na miejscu B po zamianie stron.</p>
      <p>Bez obu manewrów · miejsce A {controlWins} z {input.count} · miejsce B {controlB} z {input.count}. Cena nauki każdego manewru wynosi {control.price}.</p>
      {inconclusive && <div className="space-y-1 rounded-md border border-amber-500 p-3">
        <p className="font-semibold">Ocena ceny nierozstrzygnięta</p>
        {rankingWarning && <p>{rankingWarning}</p>}
      </div>}
      <p className="text-muted-foreground">Ślady użycia i efektu poniżej pochodzą z walk badanej postaci na miejscu A.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {moves.map(({ id, label, row, seats, traceWarning, gainWarning }) => (
          <div className="min-w-0 space-y-2 rounded-lg bg-muted/60 p-3" role="group" aria-label={label} key={id}>
            <h4 className="break-words font-semibold">{label}</h4>
            <dl className="space-y-2">
              {seats.map(seat => {
                const effect = priceEffect(seat.wins, seat.control, input.count, control.price);
                return (
                  <div key={seat.name}>
                    <dt className="font-medium">Miejsce {seat.name} · {seat.wins} z {input.count} wygranych</dt>
                    <dd>{signed.format(effect.gain)} p.p. względem walk bez obu · {formatRate(effect.perUnit)}</dd>
                  </div>
                );
              })}
            </dl>
            <div className="space-y-1 border-t pt-2">
              <p>Deklaracje i reakcje · {row?.declarations ?? 0}</p>
              <p>Walki z potwierdzonym efektem · {row?.effectFights ?? 0}</p>
              {!!row?.capacityFights && <p>{isDefenseCapacity(row.capacityDetail)
                ? "Walki ze zwiększoną pulą obrony" : capacityLabel(row.capacityDetail) + " · liczba walk"} · {row.capacityFights}</p>}
              {!!row?.limitedFights && <p>Walki z częściowym śladem · {row.limitedFights}</p>}
              {traceWarning && <p className="font-medium">{traceWarning}</p>}
              {gainWarning && <p className="font-medium">{gainWarning}</p>}
            </div>
          </div>
        ))}
      </div>
      <label className="block font-medium">Próbna cena drugiego manewru
        <Input type="number" step="any" min={0} max={100000} className="mt-1 max-w-36" value={price} onChange={event => setPrice(event.target.value)} />
      </label>
      <p role="status" className="break-words">{invalid ? "Wybierz cenę od 0 do 100 000." : <>
        {second.label} · {second.seats.map(seat => "miejsce " + seat.name + " " + formatRate(priceEffect(seat.wins, seat.control, input.count, +price).perUnit)).join(" · ")}
      </>}</p>
      <p className="text-xs text-muted-foreground">Dzielimy zmianę odsetka eliminacji przez cenę nauki. Cena jest założeniem obliczenia wskaźnika. Akcje, odnowienia i wyniki pochodzą z zakończonych walk.</p>
    </section>
  );
}
