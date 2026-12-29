import { useMemo, useState } from "react";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import type { SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { collectAbilityEvidence } from "@/domain/combat-lab/analysis/abilityEvidence";
import { duelParticipants } from "@/domain/combat-lab/engine/participants";
import { abilityKey } from "@/domain/combat-lab/analysis/abilitySeries";
import { abilityLabel, observationLabel, traceReason } from "../report/abilityLabels";

type Props = {
  log: CombatLog;
  configuration: SavedSimulationConfiguration;
  onJump: (index: number) => void;
};

export function AbilityTrace({ log, configuration, onJump }: Props)
{
  const { a, b } = duelParticipants(configuration.a, configuration.b);
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => open ? collectAbilityEvidence(log, [configuration.a, configuration.b]) : [],
    [open, log, configuration]);
  return (
    <details className="space-y-2 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]"
      onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold">Zdolności w tej walce</summary>
      {open && <>
        <p>Wybierz zdarzenie, by przejść do dziennika. Efekt potwierdza rozliczenie zdolności, nawet jeśli obrona pochłonęła obrażenia.
          Przyznane premie i koszty pokazujemy osobno. Częściowy ślad może oznaczać samo przygotowanie premii. Brak śladu nie wyklucza działania stałej premii w profilu.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[a, b].map(({ id, name }) => {
            const abilities = rows.filter(row => row.combatantId === id);
            return (
              <div className="min-w-0" key={id}>
                <h4 className="font-semibold">{name}</h4>
                {!abilities.length && <p>Brak zdolności w kopii profilu.</p>}
                {abilities.map(row => {
                  const effects = row.observations.filter(event => event.kind === "effect").length;
                  const label = abilityLabel(row);
                  return row.observations.length ? (
                    <details key={abilityKey(row)} className="border-t py-2">
                      <summary className="cursor-pointer">{label} · potwierdzone efekty {effects}</summary>
                      <ol className="mt-1 max-h-56 overflow-y-auto">
                        {row.observations.map(({ eventIndex, kind, grade, choice, detail, relatedEventIndex }, i) => (
                          <li key={i}>
                            <button type="button" className="min-h-9 text-left underline underline-offset-2"
                              onClick={() => onJump(eventIndex)}>
                              {observationLabel({ kind, detail })} · zdarzenie {eventIndex + 1}
                              {grade !== undefined && (row.family || grade !== row.grade) && " · ranga " + grade}
                              {choice && (choice === "attack" ? " · atak" : " · obrona")}
                            </button>
                            {relatedEventIndex !== undefined && relatedEventIndex !== eventIndex &&
                              <button type="button" className="ml-2 min-h-9 text-left text-xs underline"
                                onClick={() => onJump(relatedEventIndex)}>Powiązane zdarzenie {relatedEventIndex + 1}</button>}
                            <p className="text-xs text-muted-foreground">{traceReason({ kind, detail })}</p>
                          </li>
                        ))}
                      </ol>
                    </details>
                  ) : <p key={abilityKey(row)} className="border-t py-2 text-muted-foreground">{label} · brak śladu</p>;
                })}
              </div>
            );
          })}
        </div>
      </>}
    </details>
  );
}
