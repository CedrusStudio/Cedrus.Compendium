"use client";

import { useModeFamilies } from "@/application/combat-lab/hooks/useModeFamilies";
import type { SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { selectMode } from "@/domain/combat-lab/engine/selectMode";
import { StanceVariant } from "./StanceVariant";
import { validPerfectionStance } from "./combatantSelection";

export function PerfectionStanceSelector({ primary, state, value, onChange }: {
  primary: SnapshotMode;
  state?: SnapshotMode;
  value?: SnapshotMode;
  onChange: (mode: SnapshotMode | undefined) => void;
})
{
  const { families } = useModeFamilies("stance", "");
  const options = families.flatMap(family => family.grades
    .map(grade => selectMode("stance", family, grade))
    .filter(mode => validPerfectionStance(mode, primary, state)));
  const key = (mode: SnapshotMode) => JSON.stringify([mode.name, mode.baseGrade]);
  const selected = value && options.some(option => key(option) === key(value)) ? value : undefined;

  return (
    <div className="min-w-0 space-y-1">
      <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
        Dodatkowa postawa przy Perfekcji
        <select className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm text-foreground"
          value={selected ? key(selected) : ""}
          onChange={event => onChange(options.find(option => key(option) === event.target.value))}>
          <option value="">Bez dodatkowej postawy</option>
          {options.map(option => (
            <option key={key(option)} value={key(option)}>{option.name} · ranga {option.baseGrade}</option>
          ))}
        </select>
      </label>
      {selected && <StanceVariant mode={selected} onChange={onChange} perfection />}
    </div>
  );
}
