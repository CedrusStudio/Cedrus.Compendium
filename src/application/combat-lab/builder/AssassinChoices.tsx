"use client";

import { useId } from "react";
import { Label } from "@/common/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/common/components/ui/select";
import { assassinDamageSources, assassinWeaponSources } from "@/domain/combat-lab/engine/assassinDice";
import type { AssassinPreferences } from "@/domain/combat-lab/engine/assassinPreferences";
import { selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";

const labels = {
  leadingWeapon: "Broń główna", secondaryWeapon: "Broń dodatkowa",
  damageBonus: "Obrażenia", additionalDamageBonus: "Dodatkowe obrażenia",
};

function PoolChoice<K extends keyof typeof labels>({ label, sources, current, onChange }: {
  label: string;
  sources: K[];
  current?: K;
  onChange: (choice: K) => void;
})
{
  const id = useId();
  if (sources.length < 2) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Select value={current ?? sources[0]} onValueChange={value => {
        const selected = sources.find(item => item === value);
        if (selected) onChange(selected);
      }}>
        <SelectTrigger id={id} className="w-full min-w-0 gap-2 pr-3"><SelectValue /></SelectTrigger>
        <SelectContent>
          {sources.map(source => <SelectItem key={source} value={source}>{labels[source]}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

export function AssassinChoices({ snapshot, onChange }: {
  snapshot: CombatantSnapshot;
  onChange: (preferences: AssassinPreferences) => void;
})
{
  const offense = selectDefaultOffense(snapshot);
  if (!offense || snapshot.attackKind === "rangedMagic") return null;
  const weapons = assassinWeaponSources(offense);
  const phantom = assassinDamageSources(offense, true);
  const ordinary = assassinDamageSources(offense, false);
  const throat = phantom.length > 0 && snapshot.maneuvers.some(m => m.warrior === "throatCut");
  const move = ordinary.length > 0 && snapshot.maneuvers.some(m => m.warrior === "assassinMove");
  const damage = assassinDamageSources(offense);
  if (!throat && !move && damage.length < 2) return null;
  const choices = snapshot.assassinDice;
  return (
    <>
      {(move || throat) && <PoolChoice label={move && throat ? "Ruch i Podrzynanie · broń" : move ? "Ruch Skrytobójcy · broń" : "Podrzynanie · broń"}
        sources={weapons} current={choices?.weapon} onChange={weapon => onChange({ ...choices, weapon })} />}
      <PoolChoice label="Szósty Zmysł przeciwnika · wzmocniona kość" sources={damage} current={choices?.sixthSensePool}
        onChange={sixthSensePool => onChange({ ...choices, sixthSensePool })} />
      {throat && <PoolChoice label="Podrzynanie · widmowa kość" sources={phantom} current={choices?.throatCutPool}
        onChange={throatCutPool => onChange({ ...choices, throatCutPool })} />}
      {move && <PoolChoice label="Ruch Skrytobójcy · zamieniana kość" sources={ordinary} current={choices?.assassinMovePool}
        onChange={assassinMovePool => onChange({ ...choices, assassinMovePool })} />}
    </>
  );
}
