"use client";

/**
 * Read-only preview of the exact snapshot going into the simulation — the built
 * combatant after active and temporary profiles, with starting mode effects
 * listed separately because the engine applies them at runtime.
 */

import { ChevronDown } from "lucide-react";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { duelProfileSource, selectDefaultOffense, selectDefaultDefense } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { withoutBaseDamageDice } from "@/domain/combat-lab/engine/unarmed";
import { getActiveStanceModifierProfiles, getActiveStateModifierProfiles } from "@/domain/characters/buffs/applyBuffProfile";
import { calculateSelectedReduction } from "@/domain/characters/combat/Defense";
import type { Character } from "@/domain/characters/Character";
import type { CombatantSelection } from "./combatantSelection";
import { DefenseProfileBreakdown, OffenseProfileBreakdown } from "@/application/common/combat/CombatProfileBreakdown";
import { combatProfileSources } from "@/application/common/combat/combatProfileSources";
import { ConditionalPerks } from "@/application/common/combat/ConditionalPerks";
import { RuleCoverage } from "../report/RuleCoverage";
import { formatSnapshotAttack, SnapshotPerks } from "./SnapshotAttack";
import { SnapshotModes } from "./SnapshotModes";
import { getStatisticTotalTestValue } from "@/domain/characters/statistics/Statistic";
import { castTimingLabel } from "@/domain/characters/Castable";
import { describeManeuverDetails } from "@/domain/combat-lab/effects/describeManeuver";
import { Card, CardContent } from "@/common/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/common/components/ui/collapsible";

const ATTACK_KIND_LABELS: Record<string, string> = { melee: "zwarcie", rangedPhysical: "dystans fizyczny", rangedMagic: "dystans magiczny" };

/** All attributes shown in the preview (incl. Fechtunek/Fortel, previously missing). */
const ATTRIBUTE_ROWS: [keyof CombatantSnapshot["skills"]["attributes"], string][] = [
  ["fencing", "fechtunek"],
  ["artifice", "fortel"],
  ["precision", "precyzja"],
  ["initiative", "inicjatywa"],
  ["martialArt", "walka wręcz"],
  ["horsemanship", "jeździectwo"],
  ["fortitude", "wytrwałość"],
  ["reflex", "refleks"],
  ["willpower", "wola"],
];

export function CombatantStatsCard({ title, snapshot, character, selection }: {
  title: string;
  snapshot: CombatantSnapshot;
  character: Character;
  selection: CombatantSelection;
})
{
  const offense = selectDefaultOffense(snapshot);
  const defense = selectDefaultDefense(snapshot);
  const baseOffense = character.offenses.find(profile => profile.id === offense?.id);
  const baseDefense = character.defenses.find(profile => profile.id === defense?.id);
  const sources = [
    ...combatProfileSources(duelProfileSource({ ...character, activeBuffProfileIds: selection.activeBuffProfileIds })),
    ...selection.extraBuffProfiles.map(profile => ({ profile, label: `Porównanie w Lab · ${profile.name}` })),
  ];
  const omittedSheetModes = getActiveStanceModifierProfiles(character).length > 0 || getActiveStateModifierProfiles(character).length > 0;

  const summary = [
    ATTACK_KIND_LABELS[snapshot.attackKind] ?? snapshot.attackKind,
    `${snapshot.maxHp} HP`,
    `${snapshot.maneuvers.length} manewrów`,
    ...(snapshot.spells.length > 0 ? [`${snapshot.spells.length} zaklęć`] : []),
  ].join(" · ");

  return (
    <Card className="min-w-0 w-full sm:flex-1 sm:min-w-[260px]">
      <Collapsible defaultOpen={false}>
        <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 px-6 py-3 text-left [&[data-state=open]_svg]:rotate-180">
          <span className="flex flex-col">
            <span className="text-sm font-semibold">{title}: {snapshot.name}</span>
            <span className="text-xs text-muted-foreground">{summary}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="flex flex-col gap-2 pt-0 text-sm">
        <Row label="Tryb ataku" value={ATTACK_KIND_LABELS[snapshot.attackKind] ?? snapshot.attackKind} />
        <Row label="HP" value={`${snapshot.maxHp}${snapshot.barrier > 0 ? ` (+${snapshot.barrier} bariery)` : ""}`} />
        {(snapshot.lethalHealth > 0 || snapshot.lethalRounds > 0) && (
          <Row label="Przeżywalność / determinacja" value={`${snapshot.lethalHealth} / ${snapshot.lethalRounds}`} />
        )}

        {(snapshot.stance || snapshot.state) && <p className="text-xs text-muted-foreground">Wartości profili przed rozliczeniem trybów.</p>}
        {offense && (
          <div>
            <div className="text-xs font-medium text-muted-foreground">Atak</div>
            <div>{formatSnapshotAttack(offense)}</div>
            <div className="text-xs text-muted-foreground">krytyk: szansa {offense.leadingWeapon.critical.range}, siła {offense.leadingWeapon.critical.power}</div>
          </div>
        )}

        {offense && baseOffense && (
          <OffenseProfileBreakdown
            base={baseOffense}
            preparation={snapshot.unarmedDamageDiceOmitted ? {
              offense: withoutBaseDamageDice(baseOffense), label: "Walka bez broni · pominięte kości obrażeń z profilu",
            } : undefined}
            sources={sources}
            effective={offense}
          />
        )}

        <SnapshotPerks snapshot={snapshot} />
        <ConditionalPerks riposte={snapshot.riposte} steelResistance={snapshot.steelResistance} />
        {!!snapshot.criticalReduction && <p className="text-xs">Redukcja obrażeń krytycznych {snapshot.criticalReduction} na trafienie</p>}

        {defense && (
          <div>
            <div className="text-xs font-medium text-muted-foreground">Obrona</div>
            <div className="text-xs">blok {defense.block} · parowanie {defense.parry} · unik {defense.dodge} · pancerz {defense.protection} · odporność {defense.resistance} · niewrażliwość {defense.immunity}</div>
            <div className="text-xs text-muted-foreground">pełna redukcja: <span className="font-medium text-foreground">{calculateSelectedReduction(defense, "full")}</span></div>
          </div>
        )}

        {baseDefense && defense && <DefenseProfileBreakdown base={baseDefense} sources={sources} effective={defense} />}
        {omittedSheetModes && <p className="text-xs text-muted-foreground">
          Lab stosuje zadeklarowane postawy i stany. Zapisane na karcie profile postawy i stanu pomija.
        </p>}

        <div>
          <div className="text-xs font-medium text-muted-foreground">Atrybuty</div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs sm:grid-cols-3">
            {ATTRIBUTE_ROWS.map(([key, label]) => (
              <div key={key} className="flex justify-between gap-2">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-medium">{getStatisticTotalTestValue(snapshot.skills.attributes[key])}</span>
              </div>
            ))}
          </div>
        </div>

        <SnapshotModes snapshot={snapshot} />

        {snapshot.spells.length > 0 && (
          <div>
            <div className="text-xs font-medium text-muted-foreground">Zaklęcia ({snapshot.spells.length})</div>
            <p className="text-xs text-muted-foreground">
              Symulacja traktuje każdy z tych profili jako atak. Przy zaklęciach obronnych lub użytkowych wynik może być mylący.
            </p>
            <ul className="flex flex-col gap-0.5 text-xs">
              {snapshot.spells.map(s => (
                <li key={s.id}>
                  <span className="font-medium">{s.name}</span>
                  <span className="text-muted-foreground"> — {formatSnapshotAttack(s.offense)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <div className="text-xs font-medium text-muted-foreground">Manewry ({snapshot.maneuvers.length})</div>
          {snapshot.maneuvers.length === 0 ? (
            <div className="text-xs text-muted-foreground">brak</div>
          ) : (
            <ul className="flex flex-col gap-0.5 text-xs">
              {snapshot.maneuvers.map(m => (
                <li key={m.id}>
                  <span className="font-medium">{m.name}</span>
                  {m.simulatable === false
                    ? <span className="text-amber-600"> — niesymulowalny{m.unsupportedReason ? ` (${m.unsupportedReason})` : ""}</span>
                    : m.effects.length === 0 && !m.warrior
                      ? <span className="text-amber-600"> — brak efektów (nie zostanie użyty)</span>
                      : <span className="text-muted-foreground"> — {castTimingLabel(m, m.warrior ? m.description : "")} · {describeManeuverDetails(m)}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
      <RuleCoverage snapshot={snapshot} />
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string })
{
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
