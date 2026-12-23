"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/ui/button";
import { studyQuestions } from "@/domain/combat-lab/analysis/designer/study";
import { assumptions, checkProfiles, exportStudy, maxReceiptBytes, type CompletedStudy } from "@/domain/combat-lab/analysis/designer/receipt";
import { formatPolicy } from "../../builder/policyPresentation";
import { RuleCoverage } from "../../report/RuleCoverage";
import { ComparisonResults } from "./ComparisonResults";
import { PriceReview } from "./PriceReview";

const signed = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

export function StudyReport({ completed, stale, verified }: { completed: CompletedStudy; stale: boolean; verified: boolean })
{
  const { study } = completed;
  const { input, comparison, baseline, variant, labels } = study;
  const [note, setNote] = useState(completed.note);
  // Offline comparisons can omit a hypothetical price. Show the listed price
  // until edited, keeping the optional field absent when re-exported.
  const [trialPrice, setTrialPrice] = useState(completed.hypotheticalPrice?.toString());
  const price = trialPrice ?? study.control?.price.toString() ?? "";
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
    catch (cause)
    {
      setError(cause instanceof Error ? cause.message : "Sprawdź dane profilu przed zapisem.");
      return;
    }
    const json = exportStudy({ study, note, hypotheticalPrice: study.control && trialPrice !== undefined ? +trialPrice : undefined });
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
      {study.control && <PriceReview study={study} price={price} setPrice={setTrialPrice} invalid={priceInvalid} />}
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
