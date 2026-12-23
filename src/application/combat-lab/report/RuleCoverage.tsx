import type { RuleNote } from "@/domain/characters/combat/complexRules";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { knockdownMargin } from "@/domain/combat-lab/engine/shieldAttack";
import { maneuverOmission, ruleNotes } from "@/domain/combat-lab/engine/ruleCoverage";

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
  const shieldThreat = opponent && opponent.offenses.length > 0 && opponent.maneuvers.some(m =>
    m.warrior === "shieldAttack" && !maneuverOmission(m, opponent));
  const balance = snapshot.balance;
  const balanceLabel = balance
    ? `${snapshot.balanceVariant ? "wariant" : "karta"} k${balance.grade * 2} ${balance.bonus >= 0 ? "+" : "−"} ${Math.abs(balance.bonus)}`
    : "brak danych, założono k6 bez premii";
  return (
    <>
      {!!snapshot.unarmedDamageDiceOmitted && (
        <p className="text-xs text-amber-800 dark:text-amber-300">
          {snapshot.name} · walka bez broni. Pominięte bazowe kości obrażeń ({snapshot.unarmedDamageDiceOmitted}).
          Stałe premie i kości z efektów pozostają.
        </p>
      )}
      {(shieldThreat || snapshot.balanceVariant) && (
        <p className="text-xs">
          {snapshot.name} · Zachowanie Równowagi · {balanceLabel}.
          {shieldThreat && (!balance || balance.grade * 2 + balance.bonus <= knockdownMargin) &&
            ` Ten rzut nie może przekroczyć minimalnego ST ${knockdownMargin} po Ataku Tarczą.`}
        </p>
      )}
      <CoverageList notes={ruleNotes(snapshot, opponent)} title={`Zakres symulacji · ${snapshot.name}`} />
    </>
  );
}
