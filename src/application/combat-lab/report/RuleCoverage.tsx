import type { RuleNote } from "@/domain/characters/combat/complexRules";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { ruleNotes } from "@/domain/combat-lab/engine/ruleCoverage";

const status = { manual: "Pominięto", partial: "Częściowo", modeled: "W modelu" };

export function CoverageList({ notes, title }: { notes: RuleNote[]; title: string })
{
  if (!notes.length) return null;
  const omissions = notes.filter(item => item.support !== "modeled").length;
  return (
    <section className="min-w-0 break-words rounded-md border p-3 text-sm [overflow-wrap:anywhere]" aria-label={title}>
      <h4 className="font-semibold">{title}</h4>
      {omissions > 0 && (
        <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
          Pominiętej reguły nie oceniono. Brak wyniku nie oznacza zerowej skuteczności.
        </p>
      )}
      <ul className="mt-2 space-y-2 text-xs">
        {notes.map((item, index) => (
          <li key={index}>
            <strong>{item.name} {item.grade}</strong> · {status[item.support]}
            <p className="text-muted-foreground">{item.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RuleCoverage({ snapshot, opponent }: { snapshot: CombatantSnapshot; opponent?: CombatantSnapshot })
{
  return <CoverageList notes={ruleNotes(snapshot, opponent)} title={`Zakres symulacji · ${snapshot.name}`} />;
}
