"use client";

import { useId } from "react";
import { displayedText } from "@/common/translations";
import { Button } from "@/common/components/ui/button";
import { HOLD_REACTION } from "@/domain/combat-lab/engine/ai/policyNames";
import { Input } from "@/common/components/ui/input";
import { Label } from "@/common/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/common/components/ui/select";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";

export function ScriptedSequenceField({ label, maneuvers, value, onChange }: {
  label: string;
  maneuvers?: CombatantSnapshot["maneuvers"];
  value: string;
  onChange: (value: string) => void;
})
{
  const id = useId();
  const names = [...new Set(maneuvers?.filter(m => m.simulatable !== false && (m.effects.length > 0 || m.warrior)).map(m => m.name))];
  const append = (name: string) => {
    const prefix = value.trim().replace(/,+$/, "").trim();
    onChange(prefix ? prefix + ", " + name : name);
  };

  return (
    <div className="flex w-72 min-w-0 max-w-full flex-col gap-2">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{displayedText.simulationSequence}</Label>
      <Input
        id={id}
        aria-label={label + " · " + displayedText.simulationSequence}
        aria-describedby={id + "-help"}
        placeholder="Manewry po przecinku…"
        value={value}
        onChange={event => onChange(event.target.value)}
      />
      {names.length > 0 && (
        <Select value="" onValueChange={append}>
          <SelectTrigger aria-label={label + " · Dodaj manewr"} className="w-full">
            <SelectValue placeholder="Dodaj manewr do sekwencji" />
          </SelectTrigger>
          <SelectContent>
            {names.map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => append(HOLD_REACTION)}>
        {HOLD_REACTION}
      </Button>
      <p id={id + "-help"} className="text-xs text-muted-foreground">
        Podaj nazwy manewrów w kolejności użycia. Sekwencja się powtarza i respektuje warunki użycia manewrów.
        Przycisk „{HOLD_REACTION}” dodaje krok, który pomija najbliższą oferowaną reakcję.
      </p>
    </div>
  );
}
