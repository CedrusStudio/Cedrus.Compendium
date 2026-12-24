"use client";

import { useRef, useState } from "react";
import { ArrowLeft, FileUp, Play } from "lucide-react";
import { Button } from "@/common/components/ui/button";
import { Input } from "@/common/components/ui/input";
import type { DuelMembership } from "@/domain/characters/characterMembership";
import { CombatantPreflight } from "../../builder/CombatantPreflight";
import type { CombatantProfileReview } from "../../builder/combatantProfileReview";
import { PolicySelect } from "../../builder/PolicySelect";
import { designerExamples } from "@/domain/combat-lab/analysis/designer/examples";
import { canCompareManeuverPair, comparisonManeuvers, type VariantChange } from "@/domain/combat-lab/analysis/designer/variants";
import { MAX_DESIGNER_PAIRS, MAX_DESIGNER_ROUNDS, MAX_DESIGNER_SEED } from "@/domain/combat-lab/analysis/designer/pairedComparison";
import { prepareStudy, studyQuestions, type DesignerInput } from "@/domain/combat-lab/analysis/designer/study";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { useComparison } from "./useComparison";
import { StudyReport } from "./StudyReport";
import { ParticipantPicker, VariantFields, type Changes } from "./VariantFields";

export type DesignerRoster = {
  source: DesignerInput["source"];
  entries: CombatantSnapshot[];
  memberships?: ReadonlyMap<string, DuelMembership | undefined>;
  profileReviews?: ReadonlyMap<string, CombatantProfileReview>;
  policy: string;
  count: number;
};

const questions = [
  ["damage", "Obrażenia"], ["protection", "Ochrona"], ["archetype", "Archetypy"], ["maneuvers", "Cena manewrów"],
] as const;

export function DesignerPanel({ roster, onBack }: { roster?: DesignerRoster; onBack?: () => void })
{
  const [examples] = useState(designerExamples);
  const entries = roster?.entries ?? examples;
  const [subjectId, setSubjectId] = useState(entries[0].id);
  const [opponentId, setOpponentId] = useState(entries[1].id);
  const [changes, setChanges] = useState<Changes>({ replacementId: "", firstId: "", secondId: "", damage: "2", protection: "2" });
  const [kind, setKind] = useState<VariantChange["kind"]>("damage");
  const [policyA, setPolicyA] = useState(roster?.policy ?? "balanced");
  const [policyB, setPolicyB] = useState(roster?.policy ?? "balanced");
  const fromMatrix = roster?.source === "matrix";
  const [count, setCount] = useState(String(Math.min(roster?.count ?? 128, MAX_DESIGNER_PAIRS)));
  const [seed, setSeed] = useState(fromMatrix ? "0" : "15001");
  const [limit, setLimit] = useState(fromMatrix ? "100" : "8");
  const { start, cancel, running, error, last } = useComparison();
  const file = useRef<HTMLInputElement>(null);

  const subject = entries.find(entry => entry.id === subjectId)!;
  const rest = entries.filter(entry => entry.id !== subjectId);
  const opponent = rest.find(entry => entry.id === opponentId) ?? rest[0];
  const alternatives = rest.filter(entry => entry !== opponent);
  const replacement = alternatives.find(entry => entry.id === changes.replacementId) ?? alternatives[0];
  const moves = kind === "maneuvers" ? comparisonManeuvers(subject) : [];
  const eligible = moves.filter(m => moves.some(other => canCompareManeuverPair(subject, m, other)));
  const first = eligible.find(m => m.id === changes.firstId) ?? eligible[0];
  const samePrice = first ? eligible.filter(m => canCompareManeuverPair(subject, first, m)) : [];
  const second = samePrice.find(m => m.id === changes.secondId) ?? samePrice[0];

  function readForm()
  {
    if (kind === "archetype" && !replacement)
      throw new Error("Dodaj do zestawienia dwa archetypy i wspólnego przeciwnika.");
    if (kind === "maneuvers" && (!first || !second))
      throw new Error("Brak dwóch różnych obsługiwanych manewrów w tej samej cenie. Zmień badaną postać lub jej wyposażenie.");
    if (!seed || !Number.isSafeInteger(+seed) || +seed < 0 || +seed + +count - 1 > MAX_DESIGNER_SEED)
      throw new Error("Podaj całkowite ziarna od 0 do " + MAX_DESIGNER_SEED + ".");
    if (!Number.isSafeInteger(+count) || +count < 1 || +count > MAX_DESIGNER_PAIRS)
      throw new Error("Liczba par musi mieścić się w zakresie 1–" + MAX_DESIGNER_PAIRS + ".");
    if (!Number.isSafeInteger(+limit) || +limit < 1 || +limit > MAX_DESIGNER_ROUNDS)
      throw new Error("Wybierz limit od 1 do " + MAX_DESIGNER_ROUNDS + " rund.");
    const change: VariantChange = kind === "archetype" ? { kind, replacement }
      : kind === "maneuvers" ? { kind, firstId: first.id, secondId: second.id }
      : { kind, delta: changes[kind] === "" ? NaN : Number(changes[kind]) };
    const input = {
      subject, opponent, change, policyA, policyB, source: roster?.source ?? "examples",
      count: +count, seedStart: +seed, maxRounds: +limit,
    } satisfies DesignerInput;
    return prepareStudy(input);
  }

  let plan: ReturnType<typeof prepareStudy> | undefined;
  let issue = "";
  try { plan = readForm(); }
  catch (cause) { issue = cause instanceof Error ? cause.message : "Sprawdź dane wariantów."; }

  const input = plan?.input;
  const inspections = plan && (kind === "archetype" || kind === "maneuvers") ? [
    { label: "Baza", ...plan.baseline, cardId: subject.id },
    { label: "Wariant", ...plan.variant, cardId: kind === "archetype" ? replacement.id : subject.id },
  ] : [{ label: "Karty", a: subject, b: opponent, cardId: subject.id }];

  return (
    <section className="min-w-0 space-y-5 [overflow-wrap:anywhere]" aria-label="Projektant pojedynków">
      <div className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {onBack ? <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft /> Wróć do zestawienia</Button> :
            <span className="text-sm font-medium">Próba na trzech przykładowych postaciach</span>}
          <input ref={file} type="file" accept=".json,application/json" aria-label="Plik porównania" hidden
            onChange={event => {
              const chosen = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (chosen) start({ file: chosen });
            }} />
          <Button size="sm" variant="outline" disabled={running} onClick={() => file.current?.click()}><FileUp /> Odtwórz z pliku</Button>
        </div>
        {fromMatrix && <p className="mb-3 text-sm">Kopie z wybranej komórki macierzy. Bieg zaczyna się od ziarna 0.
          {roster.count > MAX_DESIGNER_PAIRS && " Skrócono serię do pierwszych " + MAX_DESIGNER_PAIRS + " par."}</p>}
        <fieldset disabled={running} className="min-w-0 space-y-4">
          <div className="grid gap-1 rounded-lg bg-muted p-1 sm:grid-cols-4" role="group" aria-label="Porównywany parametr">
            {questions.map(([value, name]) =>
              <Button key={value} aria-pressed={kind === value} onClick={() => setKind(value)}
                className="h-auto min-h-9 whitespace-normal px-2" variant={kind === value ? "default" : "ghost"}>{name}</Button>)}
          </div>
          <h3 className="text-lg font-semibold tracking-tight">{studyQuestions[kind]}</h3>
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <ParticipantPicker label="Badana postać" options={entries} selected={subject} onChange={id => {
              if (id === opponent.id) setOpponentId(subject.id);
              setSubjectId(id);
            }} />
            <ParticipantPicker label="Stały przeciwnik" options={rest} selected={opponent} onChange={setOpponentId} />
          </div>
          <VariantFields {...{ kind, subject, alternatives, replacement, eligible, samePrice, first, second, changes, setChanges }} />
          <div className="grid min-w-0 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm">Liczba par<Input type="number" min={1} max={MAX_DESIGNER_PAIRS} value={count} onChange={event => setCount(event.target.value)} /></label>
            <label className="space-y-1 text-sm">Pierwsze ziarno<Input type="number" min={0} max={MAX_DESIGNER_SEED} value={seed} onChange={event => setSeed(event.target.value)} /></label>
            <label className="space-y-1 text-sm">Limit rund<Input type="number" min={1} max={MAX_DESIGNER_ROUNDS} value={limit} onChange={event => setLimit(event.target.value)} /></label>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <PolicySelect label="Strategia obu wariantów" value={policyA} onChange={setPolicyA} />
            <PolicySelect label="Strategia przeciwnika" value={policyB} onChange={setPolicyB} />
          </div>
          {roster && (
            <details className="space-y-2 text-sm">
              <summary className="cursor-pointer font-medium">Sprawdź karty przed porównaniem</summary>
              <p>Przypisania odzwierciedlają stan kart przy tworzeniu zestawienia.
                {kind === "maneuvers" && " W próbie ceny każda wersja zachowuje jeden z dwóch porównywanych manewrów."}</p>
              {inspections.map(({ label, a, b, cardId }) => (
                <div key={label} className="grid gap-3 md:grid-cols-2">
                  <div className="min-w-0">
                    <strong>{label} · A · {a.name}</strong>
                    <CombatantPreflight snapshot={a} opponent={b} membership={roster.memberships?.get(cardId)}
                      profileReview={roster.profileReviews?.get(cardId)} />
                  </div>
                  <div className="min-w-0">
                    <strong>{label} · B · {b.name}</strong>
                    <CombatantPreflight snapshot={b} opponent={a} membership={roster.memberships?.get(b.id)}
                      profileReview={roster.profileReviews?.get(b.id)} />
                  </div>
                </div>
              ))}
            </details>
          )}
        </fieldset>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {running ? <Button onClick={cancel} variant="outline">Przerwij obliczenia</Button>
            : <Button disabled={!input} onClick={() => input && start({ input })}><Play /> Porównaj warianty</Button>}
          <p role="status" className="text-sm text-muted-foreground">
            {running ? "Przeliczam walki…" : issue || "Te same ziarna. Karty postaci pozostają bez zmian."}
          </p>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      </div>
      {last && <StudyReport key={last.revision} completed={last.run} verified={last.verified}
        stale={JSON.stringify(input) !== JSON.stringify(last.run.study.input) || !!error || running} />}
    </section>
  );
}
