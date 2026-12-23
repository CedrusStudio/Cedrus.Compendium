"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { parseRequiredNumberInput } from "@/common/global/numericInput";
import {
  resolveSweepingStrike,
  SWEEPING_STRIKE_MIN_TARGETS,
  SWEEPING_STRIKE_RANKS,
  SWEEPING_STRIKE_SEED_MAX,
  SweepingStrikeOverflowError,
  sweepingStrikeTargetLimit,
  type SweepingStrikeDamage,
  type SweepingStrikeDie,
  type SweepingStrikeRank,
  type SweepingStrikeTarget,
} from "@/domain/combat-lab/engine/sweepingStrike";

const invalidInputs = "Uzupełnij wszystkie pola poprawnymi liczbami całkowitymi.";
const missingDieFace = "Wpisz wynik każdej dodanej kości lub usuń pustą pozycję.";
const unsafeResult = "Suma lub wynik przekracza zakres dokładnych liczb całkowitych. Skoryguj skrajne wartości.";

const rankLabels = { 1: "I", 2: "II", 3: "III" } satisfies Record<SweepingStrikeRank, string>;

const baseFields = [
  ["immunity", "Niewrażliwość", 0, 0],
  ["criticalReduction", "Redukcja krytyka", 0, 0],
  ["hp", "Aktualne PŻ"],
  ["barrier", "Aktualna bariera", 0, 0],
  ["resistance", "Odporność", 0, 0],
  ["sources", "Źródła obrażeń od początku rundy", 0, 0],
] as const;

const reductionFields = [
  ["parry", "Parowanie"],
  ["dodge", "Uniki"],
  ["block", "Blokowanie"],
  ["armor", "Pancerz"],
  ["unique", "Redukcja dodatkowa"],
] as const;

function targetName(index: number): string
{
  return index === 0 ? "Cel główny" : `Cel dodatkowy ${index}`;
}

function fieldName(index: number, field: string): string
{
  return `target-${index}-${field}`;
}

function targetFromForm(data: FormData, index: number): SweepingStrikeTarget
{
  const read = (field: string) => readNumber(data, fieldName(index, field));
  return {
    criticalReduction: read("criticalReduction"),
    hp: read("hp"),
    barrier: read("barrier"),
    defense: {
      immunity: read("immunity"),
      resistance: read("resistance"),
      parry: read("parry"),
      dodge: read("dodge"),
      block: read("block"),
      protection: read("armor"),
      bonus: read("unique"),
    },
    spent: {
      sources: read("sources"),
      parry: read("spent-parry"),
      dodge: read("spent-dodge"),
      block: read("spent-block"),
      armor: read("spent-armor"),
      unique: read("spent-unique"),
    },
  };
}

function readNumber(data: FormData, name: string): number
{
  return parseRequiredNumberInput(String(data.get(name) ?? ""));
}

function dieFromForm(data: FormData, id: number): SweepingStrikeDie
{
  return {
    face: readNumber(data, `die-${id}-face`),
    bonus: readNumber(data, `die-${id}-bonus`),
    critical: readNumber(data, `die-${id}-critical`),
    phantom: data.has(`die-${id}-phantom`),
  };
}

function NumberField({ name, label, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER, initial }: {
  name: string; label: string; min?: number; max?: number; initial?: number;
})
{
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      {label}
      <Input name={name} type="number" step={1} min={min} max={max}
        defaultValue={initial} required />
    </label>
  );
}

function DieFields({ id, index, onRemove }: { id: number; index: number; onRemove: () => void })
{
  const title = `Kość ${index + 1}`;
  return (
    <fieldset className="min-w-0 space-y-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField name={`die-${id}-face`} label="Wynik kości" min={1} />
        <NumberField name={`die-${id}-bonus`} label="Premia na kość" initial={0} />
        <NumberField name={`die-${id}-critical`} label="Premia krytyczna" initial={0} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name={`die-${id}-phantom`} className="size-4 accent-primary" />
          Kość widmowa
        </label>
        <Button type="button" variant="outline" size="sm" aria-label={`Usuń kość ${index + 1}`} onClick={onRemove}>Usuń</Button>
      </div>
    </fieldset>
  );
}

function TargetFields({ index }: { index: number })
{
  return (
    <fieldset className="min-w-0 space-y-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{targetName(index)}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {baseFields.map(([key, label, min, initial]) => (
          <NumberField key={key} name={fieldName(index, key)} label={label} min={min} initial={initial} />
        ))}
      </div>
      <details className="min-w-0 rounded-md border p-3">
        <summary className="cursor-pointer text-sm font-medium">Redukcja</summary>
        <p className="mt-2 text-sm text-muted-foreground">Wpisz wartości po modyfikatorach i zużycie od początku rundy.</p>
        <div className="mt-3 grid gap-3">
          {reductionFields.map(([key, label]) => (
            <div className="grid gap-3 sm:grid-cols-2" key={key}>
              <NumberField name={fieldName(index, key)} label={label} initial={0} />
              <NumberField name={fieldName(index, `spent-${key}`)} label={`Zużycie · ${label}`} min={0} initial={0} />
            </div>
          ))}
        </div>
      </details>
    </fieldset>
  );
}

function TargetResult({ index, result }: { index: number; result: SweepingStrikeDamage })
{
  const rows = [
    ["Pominięte kości", result.removedDice.length ? result.removedDice.map(position => position + 1).join(", ") : "Brak"],
    ["Zachowane premie kości", result.keptBonus],
    ["Zachowane premie krytyczne", result.keptCritical],
    ["Obrażenia przed redukcją krytyka", result.rawDamage],
    ["Odjęta premia krytyczna", result.criticalReduction],
    ["Obrażenia przed obroną", result.damage],
    ["Zużyta odporność", result.resistance],
    ["Zużyta redukcja", result.reduction],
    ["Ubytek bariery", result.barrierLoss],
    ["Pozostała bariera", result.barrierRemaining],
    ["Ubytek PŻ", result.hpLoss],
    ["Pozostałe PŻ", result.hpRemaining],
  ] as const;

  return (
    <div className="min-w-0 space-y-1 rounded-md border p-3">
      <h4 className="text-sm font-medium">{targetName(index)}</h4>
      <dl className="grid gap-1 text-sm">
        {rows.map(([label, amount]) => (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,40%)] gap-x-3" key={label}>
            <dt>{label}</dt>
            <dd className="break-words text-right tabular-nums">{amount}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function SweepingStrikePanel()
{
  const headingId = useId();
  const [rank, setRank] = useState<SweepingStrikeRank>(1);
  const [targetCount, setTargetCount] = useState(SWEEPING_STRIKE_MIN_TARGETS);
  const [diceIds, setDiceIds] = useState([1]);
  const nextDieId = useRef(2);
  const [result, setResult] = useState<SweepingStrikeDamage[]>();
  const [errorMessage, setErrorMessage] = useState<string>();
  const limit = sweepingStrikeTargetLimit(rank);

  function clearDraftResult()
  {
    setResult(undefined);
    setErrorMessage(undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>)
  {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try
    {
      setResult(resolveSweepingStrike({
        rank,
        seed: readNumber(data, "seed"),
        flatBonus: readNumber(data, "flat-bonus"),
        dice: diceIds.map(id => dieFromForm(data, id)),
        targets: Array.from({ length: targetCount }, (_, index) => targetFromForm(data, index)),
      }));
      setErrorMessage(undefined);
    }
    catch (error)
    {
      if (!(error instanceof RangeError)) throw error;
      setResult(undefined);
      setErrorMessage(error instanceof SweepingStrikeOverflowError ? unsafeResult : invalidInputs);
    }
  }

  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-4 rounded-lg border p-3 sm:p-5">
      <h2 id={headingId} className="text-xl font-semibold">Zamaszysty Cios</h2>
      <p className="text-sm text-muted-foreground">
        Wybierz różnych wrogów w zasięgu. Każdy osobno zużywa odporność, redukcję i barierę.
        Pozostałe obrażenia w PŻ są dzielone przez dwa i zaokrąglane w dół.
      </p>
      <form className="min-w-0 space-y-4" onSubmit={submit} onChange={clearDraftResult} onInvalid={event => {
        if (event.target instanceof HTMLInputElement)
        {
          const input = event.target;
          const details = input.closest("details");
          if (details) details.open = true;
          const missingFace = input.name.startsWith("die-") && input.name.endsWith("-face") && input.validity.valueMissing;
          const outsideRange = input.validity.rangeOverflow || input.validity.rangeUnderflow;
          const message = outsideRange ? `Wpisz liczbę od ${input.min} do ${input.max}.` : invalidInputs;
          setErrorMessage(current => missingFace ? missingDieFace : current ?? message);
        }
      }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            Ranga manewru
            <select className="h-9 w-full rounded-md border bg-background px-2 text-base" value={rank} onChange={event => {
              const nextRank = SWEEPING_STRIKE_RANKS.find(option => String(option) === event.target.value);
              if (!nextRank) return;
              setRank(nextRank);
              setTargetCount(count => Math.min(count, sweepingStrikeTargetLimit(nextRank)));
            }}>
              {SWEEPING_STRIKE_RANKS.map(option => <option key={option} value={option}>{rankLabels[option]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Liczba celów
            <select className="h-9 w-full rounded-md border bg-background px-2 text-base" value={targetCount}
              onChange={event => setTargetCount(Number(event.target.value))}>
              {Array.from({ length: limit - SWEEPING_STRIKE_MIN_TARGETS + 1 }, (_, index) => index + SWEEPING_STRIKE_MIN_TARGETS)
                .map(count => <option key={count} value={count}>{count}</option>)}
            </select>
          </label>
        </div>

        <fieldset className="min-w-0 space-y-3 rounded-md border p-3">
          <legend className="px-1 text-sm font-medium">Wspólny rzut</legend>
          <p className="text-sm text-muted-foreground">
            Wpisz wyniki jednego rzutu z premiami. Ziarno ustala wspólną kolejność pomijania kości dla wszystkich
            celów. Niewrażliwość pomija kolejne zwykłe kości wraz z ich premiami. Kości widmowe zawsze pozostają.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField name="flat-bonus" label="Stała premia do ciosu" initial={0} />
            <NumberField name="seed" label="Ziarno losowania" min={0} max={SWEEPING_STRIKE_SEED_MAX} initial={1} />
          </div>
          <div className="grid gap-3">
            {diceIds.map((id, index) => (
              <DieFields key={id} id={id} index={index} onRemove={() => {
                setDiceIds(current => current.filter(candidate => candidate !== id));
                clearDraftResult();
              }} />
            ))}
          </div>
          <Button type="button" variant="outline" onClick={() => {
            const id = nextDieId.current++;
            setDiceIds(current => [...current, id]);
            clearDraftResult();
          }}>Dodaj kość</Button>
        </fieldset>

        <p className="text-sm text-muted-foreground">
          Podaj stan każdego celu tuż przed rozliczeniem obrażeń, po rozstrzygnięciu reakcji.
          Licz tylko wcześniejsze źródła obrażeń, które podlegają odporności.
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          {Array.from({ length: targetCount }, (_, index) => <TargetFields key={index} index={index} />)}
        </div>
        <Button type="submit">Rozlicz cios</Button>
        {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
      </form>

      <div role="status" className="min-w-0">
        {result && (
          <div className="space-y-2">
            <h3 className="text-base font-semibold">Wyniki ciosu</h3>
            <p className="text-sm text-muted-foreground">
              Obrażenia przed obroną to wynik po odjęciu redukcji krytyka, przed odpornością i pozostałą redukcją.
            </p>
            <div className="grid gap-3 lg:grid-cols-2">
              {result.map((target, index) => <TargetResult key={index} index={index} result={target} />)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
