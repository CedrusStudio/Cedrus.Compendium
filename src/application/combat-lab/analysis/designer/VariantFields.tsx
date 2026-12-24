import { castTimingLabel } from "@/domain/characters/Castable";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { selectDefaultDefense, selectDefaultOffense } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { VariantChange } from "@/domain/combat-lab/analysis/designer/variants";
import { Input } from "@/ui/input";

const selectStyle = "mt-1 h-10 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm";

export function ParticipantPicker({ label, options, selected, onChange }: {
  label: string;
  options: CombatantSnapshot[];
  selected: CombatantSnapshot;
  onChange: (id: string) => void;
})
{
  const offense = selectDefaultOffense(selected);
  return (
    <div className="min-w-0 space-y-1">
      <label className="block text-sm font-medium">{label}
        <select className={selectStyle} value={selected.id} onChange={event => onChange(event.target.value)}>
          {options.map(o => <option value={o.id} key={o.id}>{o.name}</option>)}
        </select>
      </label>
      <p className="text-xs text-muted-foreground"><span className="sm:hidden">{selected.name} · </span>{selected.maxHp} PŻ · {offense?.name || "Bez profilu ataku"} · ochrona {selectDefaultDefense(selected)?.protection ?? 0}</p>
    </div>
  );
}

export type Changes = {
  replacementId: string;
  firstId: string;
  secondId: string;
  damage: string;
  protection: string;
};

type Props = {
  subject: CombatantSnapshot;
  kind: VariantChange["kind"];
  changes: Changes;
  setChanges: (updated: Changes) => void;
  alternatives: CombatantSnapshot[];
  replacement?: CombatantSnapshot;
  eligible: ManeuverDefinition[];
  samePrice: ManeuverDefinition[];
  first?: ManeuverDefinition;
  second?: ManeuverDefinition;
};

export function VariantFields(props: Props)
{
  const { subject, kind, changes, setChanges, first, second } = props;
  if (kind === "archetype")
    return props.replacement && <ParticipantPicker label="Drugi archetyp" options={props.alternatives} selected={props.replacement}
      onChange={replacementId => setChanges({ ...changes, replacementId })} />;
  if (kind === "maneuvers")
    return first && second && (
      <div className="space-y-2 rounded-md border p-3">
        <div className="grid gap-3 md:grid-cols-2">
          {[first, second].map((current, index) =>
            <div className="min-w-0" key={index}>
              <label className="block text-sm">{index === 0 ? "Manewr bazowy" : "Manewr na wymianę"}
                <select className={selectStyle} value={current.id} onChange={event =>
                  setChanges({ ...changes, [index ? "secondId" : "firstId"]: event.target.value })}>
                  {(index ? props.samePrice : props.eligible).map(m => <option key={m.id} value={m.id}>{m.name} · ranga {m.grade} · cena {m.price}</option>)}
                </select>
              </label>
              <p className="mt-1 text-xs text-muted-foreground">{castTimingLabel(current, current.description)} · {current.description}</p>
            </div>)}
        </div>
        <p className="text-xs text-muted-foreground">Każda kopia zachowuje jeden z tych manewrów. Trzecia walczy bez obu. Inne zdolności pozostają. Na liście są tylko obsługiwane pary o tej samej cenie.</p>
      </div>
    );
  const damage = kind === "damage";
  const current = damage ? selectDefaultOffense(subject)?.damageBonus.bonus : selectDefaultDefense(subject)?.protection;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 p-3">
      <label className="space-y-1 text-sm font-medium">{damage ? "Zmiana obrażeń" : "Zmiana ochrony"}
        <Input type="number" className="w-28 bg-background" min={-100} max={100} value={changes[kind]}
          onChange={event => setChanges({ ...changes, [kind]: event.target.value })} />
      </label>
      <div className="min-w-0 flex-1 basis-52 text-sm">
        {current !== undefined && changes[kind] && <strong className="tabular-nums">
          {damage ? "Stała premia " : "Ochrona pancerza "}{current} → {current + Number(changes[kind])}
        </strong>}
        <p className="text-xs text-muted-foreground">{damage ? "Raz na fizyczny cios wybranym profilem, niezależnie od liczby kości." : "Pula ochrony wybranego profilu odnawia się co rundę. Odporność pozostaje bez zmian."}</p>
      </div>
    </div>
  );
}
