"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { priceEffect, studyQuestions, type Study } from "@/domain/combat-lab/analysis/designer/study";
import { assumptions, checkProfiles, exportStudy, maxReceiptBytes, type CompletedStudy } from "@/domain/combat-lab/analysis/designer/receipt";
import { formatPolicy } from "../../builder/policyPresentation";
import { RuleCoverage } from "../../report/RuleCoverage";
import { ComparisonResults } from "./ComparisonResults";

const signed = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

export function StudyReport({ completed, stale, verified }: { completed: CompletedStudy; stale: boolean; verified: boolean })
{
  const { study } = completed;
  const { input, comparison, baseline, variant, labels } = study;
  const [note, setNote] = useState(completed.note);
  const [price, setPrice] = useState(String(completed.hypotheticalPrice ?? ""));
  const [error, setError] = useState("");
  const priceInvalid = !!study.control && (!price || !Number.isFinite(+price) || +price < 0 || +price > 100000);
  const means = [comparison.baseline, comparison.variant].map(summary =>
    Object.entries(summary.rounds).reduce((sum, [rounds, frequency]) => sum + Number(rounds) * frequency, 0) / input.count);
  const average = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });
  const before = comparison.baseline.outcomes.eliminationWin;
  const after = comparison.variant.outcomes.eliminationWin;
  const delta = (after - before) * 100 / input.count;
  const gained = comparison.pairs.filter(p => p.baseline.outcome !== "eliminationWin" && p.variant.outcome === "eliminationWin").length;
  const lost = comparison.pairs.filter(p => p.baseline.outcome === "eliminationWin" && p.variant.outcome !== "eliminationWin").length;

  function download()
  {
    try { checkProfiles(input); }
    catch
    {
      setError("Profil wykracza poza zakres odtwarzania plików. Wynik pozostaje dostępny w widoku.");
      return;
    }
    const json = exportStudy({ study, note, hypotheticalPrice: study.control ? +price : undefined });
    const blob = new Blob([json], { type: "application/json" });
    if (blob.size > maxReceiptBytes)
    {
      setError("Wynik przekracza 8 MiB. Zmniejsz liczbę par i ponów obliczenia.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "compendium-" + input.change.kind + "-" + input.seedStart + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section aria-label="Ostatnie zakończone porównanie" className="space-y-5">
      {stale && <p role="status" className="rounded-md border border-amber-500 p-3 text-sm">Poniżej widzisz ostatnie zakończone porównanie. Jego ustawienia są niezależne od bieżącego formularza.</p>}
      {verified && <p role="status" className="text-sm font-medium">Odtworzono z pliku. Wyniki wszystkich par są zgodne. Formularz powyżej pozostał bez zmian.</p>}
      <div className="space-y-3 rounded-xl border p-4">
        <h3 className="font-semibold">{studyQuestions[input.change.kind]}</h3>
        <p className="text-sm">A · {input.subject.name} przeciw B · {input.opponent.name}.
          {" "}{labels[0]} → {labels[1]}.</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg bg-muted/60 p-4">
          <div className="text-2xl font-semibold tabular-nums">{signed.format(delta)} p.p.</div>
          <div className="min-w-0 flex-1 basis-52 text-sm">
            <strong>Wygrane A przez eliminację · {before} → {after} na {input.count}</strong>
            <p>Wariant zyskał {gained} takich wygranych i stracił {lost}. Prowadzenie po limicie liczymy osobno.</p>
            <p>Średnia liczba rund · {average.format(means[0])} → {average.format(means[1])}</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {input.source === "examples" ? "Postacie przykładowe" : "Kopie z zestawienia"} · {baseline.rulesVersion}
          {" · "}ziarna {input.seedStart}–{input.seedStart + input.count - 1} · limit {input.maxRounds} rund · dystans normalny
          {" · "}A {formatPolicy(baseline.policyA)} · B {formatPolicy(baseline.policyB)}
        </p>
        <div className="text-sm">
          <strong>Po zamianie miejsc · {study.reversed.baselineWins} → {study.reversed.variantWins} eliminacji na {input.count}</strong>
          {study.reversed.controlWins !== undefined && <span> · bez obu manewrów {study.reversed.controlWins}</span>}
          <p className="text-xs text-muted-foreground">Badana postać gra teraz jako B. Strategie idą za postaciami. Te same rzuty inicjatywy mogą przypaść drugiej stronie. Poniższe wykresy dotyczą pierwotnego ustawienia.</p>
        </div>
        <details className="space-y-2 text-sm">
          <summary className="cursor-pointer">Założenia i ograniczenia reguł</summary>
          {assumptions.map(text => <p key={text}>{text}</p>)}
          {input.change.kind === "archetype" && <p>Porównujesz całe profile postaci. Różnice sprzętu, umiejętności i dostępnych manewrów działają łącznie.</p>}
          {input.change.kind === "damage" && <p>Zmiana dotyczy wyłącznie stałej premii wybranego ataku fizycznego przed innymi efektami i redukcją.</p>}
          <RuleCoverage snapshot={baseline.a} opponent={baseline.b} />
          <RuleCoverage snapshot={variant.a} opponent={variant.b} />
          <RuleCoverage snapshot={baseline.b} opponent={baseline.a} />
          {input.change.kind !== "damage" && input.change.kind !== "protection" &&
            <RuleCoverage snapshot={variant.b} opponent={variant.a} />}
        </details>
      </div>
      {study.control && <PriceReview study={study} price={price} setPrice={setPrice} invalid={priceInvalid} />}
      <ComparisonResults baseline={baseline} variant={variant} labels={labels} result={comparison} evidence={study.evidence} />
      <div className="space-y-3 rounded-lg border p-4">
        <label className="block text-sm font-medium">Decyzja projektowa i uzasadnienie
          <textarea maxLength={2000} className="mt-1 min-h-24 w-full rounded-md border bg-background p-2 font-normal"
            placeholder="Co zostawiasz, co zmieniasz i co jeszcze trzeba sprawdzić?" value={note} onChange={event => setNote(event.target.value)} />
        </label>
        <p className="text-xs text-muted-foreground">Pobierz plik przed zmianą widoku albo kolejną próbą. Zawiera kopie profili, parametry, wyniki par i notatkę. Chroń dane postaci. Odtwarzaj tylko własne pliki.</p>
        <Button className="h-auto min-h-9 whitespace-normal" disabled={priceInvalid} variant="outline" onClick={download}><Download /> Pobierz porównanie JSON</Button>
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}

function PriceReview({ study, price, setPrice, invalid }: {
  study: Study;
  price: string;
  setPrice: (price: string) => void;
  invalid: boolean;
})
{
  if (!study.control || study.controlWins === undefined) return null;
  const { controlWins, control, comparison, labels, input } = study;
  if (input.change.kind !== "maneuvers") return null;
  const ids = [input.change.firstId, input.change.secondId];
  const rate = (wins: number, amount: number) => priceEffect(wins, controlWins, input.count, amount);
  const format = (value: number | null) => value === null ? "brak ilorazu przy cenie 0" : signed.format(value) + " p.p. na jednostkę ceny";
  return (
    <section aria-label="Wrażliwość na cenę" className="space-y-3 rounded-xl border p-4 text-sm">
      <h3 className="font-semibold">Ile daje zakup manewru?</h3>
      <p>Bez obu manewrów A wygrywa przez eliminację {controlWins} z {input.count} walk. Cena każdego manewru wynosi {control.price}.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {[comparison.baseline, comparison.variant].map(({ outcomes }, i) => {
          const effect = rate(outcomes.eliminationWin, control.price);
          const rows = i === 0 ? study.evidence.baseline : study.evidence.variant;
          const row = rows.find(entry => entry.kind === "maneuver" && entry.id === ids[i] && entry.combatantId === input.subject.id);
          const uses = row?.declarations ?? 0;
          return (
            <div className="rounded-lg bg-muted/60 p-3" key={i}>
              <strong>{labels[i]}</strong>
              <p>{signed.format(effect.gain)} p.p. względem walk bez obu · {format(effect.perUnit)}</p>
              <p>{uses ? "Liczba użyć · " + uses : "Brak użyć. Sprawdź warunki i strategię przed oceną ceny."}</p>
              {uses > 0 && <p>{row?.effectFights ? "Walki z potwierdzonym efektem · " + row.effectFights
                : "Są deklaracje, ale dziennik nie potwierdza efektu. Sprawdź przebieg przed oceną ceny."}</p>}
            </div>
          );
        })}
      </div>
      <label className="block font-medium">Próbna cena drugiego manewru
        <Input type="number" step="any" min={0} max={100000} className="mt-1 max-w-36" value={price} onChange={event => setPrice(event.target.value)} />
      </label>
      <p role="status">{invalid ? "Wybierz cenę od 0 do 100 000." : labels[1] + " · " + format(rate(comparison.variant.outcomes.eliminationWin, +price).perUnit)}</p>
      <p className="text-xs text-muted-foreground">Dzielimy zmianę odsetka eliminacji przez cenę nauki. Cena nie zmienia akcji w rundzie, odnowienia ani wyników walk.</p>
    </section>
  );
}
