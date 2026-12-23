import { COMBAT_RULES_VERSION, DUEL_13_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { formatPolicy } from "../builder/policyPresentation";

export function StrategySummary({ configuration }: { configuration: SavedSimulationConfiguration })
{
  const oldSequence = configuration.rulesVersion !== COMBAT_RULES_VERSION &&
    configuration.rulesVersion !== DUEL_13_RULES_VERSION && configuration.count > 1 &&
    [configuration.policyA, configuration.policyB].some(policy => policy?.name === "scripted" && (policy.sequence?.length ?? 0) > 1);
  return (
    <dl className="grid gap-2 text-sm [overflow-wrap:anywhere] sm:grid-cols-2 print:grid-cols-2" aria-label="Strategie pojedynku">
      <div>
        <dt className="text-muted-foreground">Strategia A · {configuration.a.name}</dt>
        <dd>{formatPolicy(configuration.policyA)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Strategia B · {configuration.b.name}</dt>
        <dd>{formatPolicy(configuration.policyB)}</dd>
      </div>
      {oldSequence && (
        <div className="col-span-full text-muted-foreground">
          <dt>Historyczna sekwencja manewrów</dt>
          <dd>W starszych seriach pozycja w sekwencji mogła przechodzić między walkami.
            Powtórka kolejnej walki od pierwszego kroku może różnić się od zapisanego wyniku.</dd>
        </div>
      )}
    </dl>
  );
}
