"use client";

/**
 * Extra stances a combatant may switch INTO during the fight.
 *
 * Changing stance is a move-like action in the rulebook (it costs neither the
 * attack nor a maneuver), but the engine can only offer it when there is
 * somewhere to go — a fighter who brought one stance stands in it all fight.
 * This picker is what fills that repertoire; leaving it empty keeps the old
 * behaviour exactly.
 */

import { selectMode } from "@/domain/combat-lab/engine/selectMode";
import { StanceVariant } from "./StanceVariant";
import { warlordBonuses, type WarlordChoice } from "@/domain/characters/combat/warlord";
import { useState } from "react";
import { useModeFamilies } from "@/application/combat-lab/hooks/useModeFamilies";
import type { SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { ModeFamily } from "@/domain/combat-lab/effects/ModeDefinition";
import { Input } from "@/common/components/ui/input";
import { Label } from "@/common/components/ui/label";
import { Button } from "@/common/components/ui/button";
import { X } from "lucide-react";

type StanceOption = { family: ModeFamily; grade: number; choice?: WarlordChoice };

type StanceRepertoireSelectorProps =
{
  /** Ordinary starting stances are already reachable. Warlord re-entry is declared separately. */
  active: SnapshotMode | undefined;
  value: SnapshotMode[];
  onChange: (stances: SnapshotMode[]) => void;
};

export function StanceRepertoireSelector({ active, value, onChange }: StanceRepertoireSelectorProps)
{
  const [search, setSearch] = useState("");
  const { families } = useModeFamilies("stance", search);

  const taken = new Set([...(active ? [active.name] : []), ...value.map(stance => stance.name)]);
  const options = families.flatMap<StanceOption>(family => {
    if (!family.warlordGrades?.length)
      return taken.has(family.name) ? [] : [{ family, grade: family.grades[0] ?? 1, choice: undefined }];

    return family.warlordGrades.flatMap<StanceOption>(grade => {
      const choices: (WarlordChoice | undefined)[] = grade === 1 ? [undefined] : ["attack", "defense"];
      return choices.filter(choice => !value.some(stance => stance.name === family.name && stance.baseGrade === grade
        && (grade === 1 || stance.warlordChoice === choice))).map(choice => ({ family, grade, choice }));
    });
  });
  const add = (family: ModeFamily, grade: number, choice?: WarlordChoice) =>
  {
    onChange([...value, selectMode("stance", family, grade, choice)]);
    setSearch("");
  };
  const remove = (index: number) => onChange(value.filter((_, position) => position !== index));

  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">Postawy do zmiany w walce</Label>

      {value.length === 0
        ? <p className="text-xs text-muted-foreground">Brak — postawa nie będzie zmieniana.</p>
        : (
          <div className="flex flex-wrap gap-1">
            {value.map((stance, index) => {
              const label = stanceOptionLabel(stance.name, stance.baseGrade, stance.warlordChoice);
              return (
                <span key={label} className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs">
                  {label}
                  <Button variant="ghost" size="icon" className="h-4 w-4" onClick={() => remove(index)} aria-label={`Usuń ${label} z repertuaru`}>
                    <X className="h-3 w-3" />
                  </Button>
                </span>
              );
            })}
          </div>
        )}

      {value.map((stance, index) => stance.baseGrade === 1 && (
        <StanceVariant key={stance.name} mode={stance} onChange={next => onChange(value.map((s, i) => i === index ? next : s))} />
      ))}
      {active?.warlordGrades?.length ? (
        <p className="text-xs text-muted-foreground">Aby wrócić do Postawy Wojmistrza, dodaj ją do repertuaru z wariantem na ponowne wejście.</p>
      ) : null}
      <Input placeholder="Dodaj postawę…" value={search} onChange={(event) => setSearch(event.target.value)} className="h-8" />

      {search.trim().length > 0 && (
        <div className="max-h-40 overflow-y-auto rounded border">
          {options.length === 0 && <p className="px-3 py-1.5 text-xs text-muted-foreground">Brak wyników.</p>}
          {options.map(({ family, grade, choice }) => {
            const label = stanceOptionLabel(family.name, grade, choice);
            return (
              <button key={label} type="button" className="block w-full px-3 py-1 text-left text-sm hover:bg-muted/60"
                onClick={() => add(family, grade, choice)}>
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function stanceOptionLabel(name: string, grade: number, choice: WarlordChoice | undefined): string
{
  const bonus = choice ? warlordBonuses(grade, choice) : undefined;
  const prefix = `${name} · ranga ${grade}`;
  return bonus ? `${prefix} · obrażenia +${bonus.damage}, redukcja +${bonus.reduction}` : prefix;
}
