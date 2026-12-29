import type { SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { selectMode } from "@/domain/combat-lab/engine/selectMode";
import { warlordBonuses } from "@/domain/characters/combat/warlord";

export function StanceVariant({ mode, onChange, perfection }: {
  mode: SnapshotMode;
  onChange: (mode: SnapshotMode) => void;
  perfection?: boolean;
})
{
  const verified = mode.warlordGrades;
  if (!verified?.includes(mode.baseGrade)) return null;
  const promotion = mode.baseGrade === 1;
  const grade = promotion ? verified.filter(rank => rank > 1).sort((a, b) => a - b)[0] : mode.baseGrade;
  if (grade === undefined) return null;
  const attack = warlordBonuses(grade, "attack")!;
  const defense = warlordBonuses(grade, "defense")!;
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs">
      {promotion ? "Wariant Postawy Wojmistrza przy podniesieniu rangi" : "Wariant Postawy Wojmistrza na wejście"}
      {perfection && " · Perfekcja"}
      <select className="h-9 w-full min-w-0 rounded-md border bg-background px-2"
        value={mode.warlordChoice ?? ""}
        onChange={event => {
          const choice = event.target.value;
          onChange(selectMode("stance", {
            name: mode.name, tags: mode.tags ?? [], variantsByGrade: mode.variantsByGrade,
            grades: Object.keys(mode.variantsByGrade).map(Number), warlordGrades: verified,
          }, mode.baseGrade, choice === "attack" || choice === "defense" ? choice : undefined));
        }}>
        <option value="">{promotion ? "Bez wyboru · pomiń premię wyższej rangi" : "Bez wyboru · pomiń premię"}</option>
        <option value="attack">Obrażenia +{attack.damage}, redukcja +{attack.reduction}</option>
        <option value="defense">Obrażenia +{defense.damage}, redukcja +{defense.reduction}</option>
      </select>
    </label>
  );
}
