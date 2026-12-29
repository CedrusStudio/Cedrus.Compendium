import { useState } from "react";
import { abilityKey, type AbilitySample } from "@/domain/combat-lab/analysis/abilitySeries";
import type { Study } from "@/domain/combat-lab/analysis/designer/study";
import { abilityLabel, capacityLabel, observationLabel, traceReason } from "../../report/abilityLabels";

export type SampleLink = AbilitySample & {
  arm: keyof Study["evidence"];
  label: string;
};

type Props = Pick<Study, "baseline" | "variant" | "evidence"> & {
  count: number;
  onSample: (sample: SampleLink) => void;
};

export function AbilitySeriesPanel({ baseline, variant, evidence, count, onSample }: Props)
{
  const [arm, setArm] = useState<SampleLink["arm"]>("baseline");
  const [side, setSide] = useState<"a" | "b">("a");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const profile = (arm === "baseline" ? baseline : variant)[side];
  const rows = evidence[arm].filter(row => row.combatantId === profile.id);
  const confirmed = rows.filter(row => row.effectFights > 0).length;
  const visible = rows.filter(row =>
    (filter === "all" || (filter === "effect" ? row.effectFights > 0 : filter === "silent" ? !row.sample : !row.effectFights))
    && row.name.toLowerCase().includes(search.trim().toLowerCase()));
  const field = "min-w-0 max-w-full rounded-md border bg-background px-2 py-2";
  return (
    <details className="space-y-3 rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Które zdolności zadziałały?</summary>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <select aria-label="Próba dla zdolności" className={field} value={arm}
          onChange={event => setArm(event.target.value === "baseline" ? "baseline" : "variant")}>
          <option value="baseline">Baza</option><option value="variant">Wariant</option>
        </select>
        <select aria-label="Strona dla zdolności" className={field} value={side}
          onChange={event => setSide(event.target.value === "a" ? "a" : "b")}>
          <option value="a">Strona A</option><option value="b">Strona B</option>
        </select>
        <select aria-label="Ślad w dzienniku" className={field} value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="all">Wszystkie zdolności</option><option value="effect">Z efektem</option>
          <option value="unknown">Bez potwierdzonego efektu</option><option value="silent">Bez śladu</option>
        </select>
        <input aria-label="Nazwa zdolności" placeholder="Szukaj po nazwie" className={field} value={search}
          onChange={event => setSearch(event.target.value)} />
      </div>
      <p><strong>{profile.name}</strong> · {count} walk. Zdolności z potwierdzonym efektem · {confirmed} z {rows.length} w profilu.</p>
      <p className="text-xs text-muted-foreground">
        Liczymy walki w pierwotnym ustawieniu. W jednej walce możliwe są różne zdarzenia.
        Przyznanie premii, jej aktywację i użycie liczymy osobno. Wygrana w teście nie przesądza o utracie PŻ.
        Brak śladu może wynikać z ograniczeń dziennika, także przy premiach wpisanych w profil.
      </p>
      {!visible.length && <p>{rows.length ? "Brak wyników dla tych filtrów." : "Brak zdolności w kopii profilu."}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {visible.map(row => {
          const label = abilityLabel(row);
          const { sample } = row;
          return (
            <li className="min-w-0 rounded-lg bg-muted/50 p-3" key={abilityKey(row)}>
              <strong>{label}</strong>
              {sample ? <>
                <p>Walki z efektem · {row.effectFights} / {count}</p>
                {row.kind === "maneuver" && <p>Deklaracje i reakcje · {row.declarations} w {row.declaredFights} walkach</p>}
                <p className="text-xs text-muted-foreground">{[
                  row.capacityFights && capacityLabel(row.capacityDetail).toLowerCase() + " " + row.capacityFights, row.costFights && "koszt " + row.costFights,
                  row.activeFights && "aktywacja " + row.activeFights, row.failedFights && "niepowodzenie " + row.failedFights,
                  row.interruptedFights && "przerwanie " + row.interruptedFights, row.limitedFights && "częściowy ślad " + row.limitedFights,
                ].filter(Boolean).join(" · ")}</p>
                {row.decisiveContestFights > 0 && <p>Walki, w których premia rozstrzygnęła test · {row.decisiveContestFights}</p>}
                <p>{traceReason(sample)}</p>
                <button type="button" className="min-h-9 text-left underline underline-offset-2"
                  onClick={() => onSample({ ...sample, arm, label: profile.name + " · " + label })}>
                  {observationLabel(sample)} · pokaż ziarno {sample.seed}
                </button>
              </> : <p className="text-muted-foreground">Brak śladu</p>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
