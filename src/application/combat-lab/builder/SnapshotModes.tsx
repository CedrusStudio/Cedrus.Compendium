import type { CombatantSnapshot, SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { passiveModeEffects, stateStanceExclusion } from "@/domain/combat-lab/engine/roundModes";
import { canApplyStatEffect, STAT_BUFF_DEFENSE_DICE, statEffectDeltas } from "@/domain/combat-lab/effects/statBuff";

export function SnapshotModes({ snapshot }: { snapshot: CombatantSnapshot })
{
  const { stance, state, perfectionStance } = snapshot;
  if (!stance && !state && !perfectionStance) return null;
  const exclusion = stance && stateStanceExclusion(stance, state);
  return (
    <section aria-label="Tryby zadeklarowane" className="space-y-1 text-xs">
      {state && <ModeSummary kind="Stan" mode={state} snapshot={snapshot} />}
      {stance && (
        <ModeSummary kind="Postawa" mode={stance} snapshot={snapshot} excludedTag={exclusion} />
      )}
      {perfectionStance && (
        <ModeSummary kind="Po użyciu Perfekcji" mode={perfectionStance} snapshot={snapshot}
          excludedTag={stateStanceExclusion(perfectionStance, state)} />
      )}
    </section>
  );
}

function ModeSummary({ kind, mode, snapshot, excludedTag }: {
  kind: "Stan" | "Postawa" | "Po użyciu Perfekcji";
  mode: SnapshotMode;
  snapshot: CombatantSnapshot;
  excludedTag?: string;
})
{
  const effects = passiveModeEffects(mode);
  const items = effects.flatMap(effect => {
    switch (effect.type)
    {
      case "stat":
        if (!canApplyStatEffect(effect, snapshot.usesShield))
          return ["Premia wymaga deklaracji walki bez tarczy."];
        return [
          ...statEffectDeltas(effect).map(([label, amount]) => `${label} ${amount > 0 ? "+" : ""}${amount}`),
          ...STAT_BUFF_DEFENSE_DICE.flatMap(({ field, label }) => {
            const grade = effect[field];
            return grade === undefined ? [] : [`${label} +1k${grade * 2}`];
          }),
        ];
      case "buff":
      {
        const profile = snapshot.buffProfiles.find(profile => profile.id === effect.profile.profileId);
        return [profile ? `wzmocnienie: ${profile.name}` : "Pominięto niedostępny profil wzmocnienia."];
      }
      default:
        return [];
    }
  });

  return (
    <div>
      <p className="font-medium">{kind} · {mode.name} {mode.baseGrade}</p>
      {excludedTag ? (
        <p>Stan wyklucza tę postawę przez znacznik „{excludedTag}”.</p>
      ) : items.length > 0 ? (
        <>
          <p>{items.join(" · ")}</p>
          <p className="text-muted-foreground">{kind !== "Stan"
            ? "Od wejścia do zmiany postawy. Zawieszenie lub wykluczenie odbiera jej korzyści."
            : "Od aktywacji stanu, niezależnie od zmiany postawy."}</p>
        </>
      ) : mode.review && (
        <p className="text-muted-foreground">{mode.review.reason}</p>
      )}
    </div>
  );
}
