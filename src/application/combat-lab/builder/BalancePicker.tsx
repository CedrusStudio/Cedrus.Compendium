import { useId } from "react";
import { knockdownMargin } from "@/domain/combat-lab/engine/shieldAttack";
import { balanceBonuses, type BalanceBonus } from "@/domain/combat-lab/engine/balance";
import { Label } from "@/common/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/common/components/ui/select";

type Props = {
  bonus?: BalanceBonus;
  onChange: (value: BalanceBonus | undefined) => void;
};

/** Missing character data can be tested locally without writing a talent back to the sheet. */
export function BalancePicker({ bonus, onChange }: Props)
{
  const id = useId();
  return (
    <details className="space-y-2 text-xs">
      <summary className="cursor-pointer">Zachowanie Równowagi · {bonus ? `wariant k6 + ${bonus}` : "brak danych, przyjęto k6"}</summary>
      <p className="text-muted-foreground" id={`${id}-hint`}>
        Po Ataku Tarczą trzeba przekroczyć ST wynoszące co najmniej {knockdownMargin}. K6 bez premii ani k6 + 1 nie wystarczy.
        Wariant dotyczy tylko tej symulacji. Karta pozostaje bez zmian.
      </p>
      <Label htmlFor={id}>Rzut na równowagę</Label>
      <Select value={String(bonus ?? 0)}
        onValueChange={choice => onChange(balanceBonuses.find(value => String(value) === choice))}>
        <SelectTrigger id={id} aria-describedby={`${id}-hint`}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="0">K6 bez premii (założenie)</SelectItem>
          {balanceBonuses.map(value => (
            <SelectItem key={value} value={String(value)}>Wariant k6 + {value}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </details>
  );
}
