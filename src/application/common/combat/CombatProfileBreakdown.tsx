import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Button } from "@/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { applyDefenseBuff, applyOffenseBuff } from "@/domain/characters/buffs/applyBuffProfile";
import { calculateSelectedReduction, type Defense, type ReductionType } from "@/domain/characters/combat/Defense";
import { toDamageOffenseString, toOffenseString, type Offense } from "@/domain/characters/combat/Offense";
import type { CombatProfileSource } from "./combatProfileSources";

export function formatCombatOffense(offense: Offense): string
{
  return [
    toOffenseString(offense.leadingWeapon),
    offense.secondaryWeapon && toOffenseString(offense.secondaryWeapon),
    toDamageOffenseString(offense.damageBonus),
    offense.additionalDamageBonus && toDamageOffenseString(offense.additionalDamageBonus),
  ].filter((part): part is string => !!part)
    .map((part, index) => index > 0 && !/^[+-]/.test(part) ? "+ " + part : part)
    .join(" ") || "—";
}

type ProfileChange = Pick<CombatProfileSource, "label" | "lifetime"> & { details: string };

function signed(value: number): string
{
  return value >= 0 ? `+${value}` : String(value);
}

type Presentation = "details" | "popover";

const profileNote = "Zapisany profil zawiera już premie wpisane w jego wartościach.";

function Breakdown({ title, presentation, children }: { title: string; presentation?: Presentation; children: ReactNode })
{
  if (presentation === "popover")
  {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="size-11 text-muted-foreground" aria-label={title} title={title}>
            <Info className="size-4" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={6} className="w-88 rounded-xl p-0 shadow-lg" aria-label={title}>
          <div className="space-y-1 border-b bg-muted/60 px-4 py-3">
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="text-xs text-muted-foreground">{profileNote}</p>
          </div>
          <div className="space-y-3 break-words px-4 py-3 text-sm">{children}</div>
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <details className="w-full space-y-1 rounded-md border p-2 text-left text-xs">
      <summary className="cursor-pointer font-medium">{title}</summary>
      <p className="text-muted-foreground">Profil zapisany traktujemy jako sumę wpisaną ręcznie. Premie już w nim ujęte są częścią tej sumy.</p>
      {children}
    </details>
  );
}

export function OffenseProfileBreakdown({ base, preparation, sources, effective, presentation, children }: {
  base: Offense;
  preparation?: { offense: Offense; label: string };
  sources: readonly CombatProfileSource[];
  effective: Offense;
  presentation?: Presentation;
  children?: ReactNode;
})
{
  let current = preparation?.offense ?? base;
  const changes: ProfileChange[] = [];
  for (const { profile, label, lifetime } of sources)
  {
    const previous = current;
    const next = applyOffenseBuff(previous, profile);
    const previousFormula = formatCombatOffense(previous);
    const nextFormula = formatCombatOffense(next);
    const critical = (["leadingWeapon", "secondaryWeapon"] as const).flatMap(slot => {
      const was = previous[slot]?.critical;
      const is = next[slot]?.critical;
      if (!was || !is || (was.power === is.power && was.range === is.range)) return [];
      const weapon = slot === "leadingWeapon" ? "broń wiodąca" : "broń dodatkowa";
      return [`krytyk (${weapon}): siła ${signed(is.power - was.power)}, szansa ${signed(is.range - was.range)}`];
    });
    const bonus = next.damageBonus.bonus - previous.damageBonus.bonus
      + (next.additionalDamageBonus?.bonus ?? 0) - (previous.additionalDamageBonus?.bonus ?? 0);
    const details = [
      ...(bonus ? [`obrażenia ${signed(bonus)}`] : []),
      ...(previousFormula === nextFormula ? [] : [nextFormula]),
      ...critical,
    ].join(" · ");
    if (details) changes.push({ label, lifetime, details });
    current = next;
  }
  const result = formatCombatOffense(effective);

  return (
    <Breakdown title="Rozbicie obrażeń" presentation={presentation}>
      <p>Profil zapisany ({base.name}): {formatCombatOffense(base)}</p>
      {preparation && <p>{preparation.label} → {formatCombatOffense(preparation.offense)}</p>}
      {changes.map(({ label, lifetime, details }, index) => (
        <p key={index}>{label} → {details}{lifetime && <span className="text-muted-foreground"> ({lifetime})</span>}</p>
      ))}
      <p className="font-medium">Profil do rzutu: {result}</p>
      {children}
    </Breakdown>
  );
}

const defenseLayers = [
  ["parry", "parowanie"], ["dodge", "unik"], ["block", "blok"],
  ["protection", "pancerz"], ["bonus", "premia ogólna"],
] as const;

const layersByReduction: Record<ReductionType, readonly (typeof defenseLayers)[number][]> = {
  full: defenseLayers,
  block: defenseLayers.slice(2),
  direct: defenseLayers.slice(3),
};

function defenseLayerSummary(defense: Defense, type: ReductionType): string
{
  return layersByReduction[type].map(([key, label]) => `${label} ${defense[key]}`).join(" + ");
}

function defenseSummary(defense: Defense, type: ReductionType): string
{
  return `odporność ${defense.resistance} · redukcja ${defenseLayerSummary(defense, type)} = ${calculateSelectedReduction(defense, type)}`;
}

function defenseChanges(before: Defense, after: Defense): string
{
  const layers = [...defenseLayers, ["resistance", "odporność"], ["immunity", "niewrażliwość"]] as const;
  return layers.flatMap(([key, label]) =>
    before[key] !== after[key] ? [`${label} ${signed(after[key] - before[key])}`] : []).join(" · ");
}

export function DefenseProfileBreakdown({ base, sources, effective, type = "full", presentation, bypassed, children }: {
  base: Defense;
  sources: readonly CombatProfileSource[];
  effective: Defense;
  type?: ReductionType;
  presentation?: Presentation;
  bypassed?: boolean;
  children?: ReactNode;
})
{
  let current = base;
  const changes: ProfileChange[] = [];
  for (const { profile, label, lifetime } of sources)
  {
    const next = applyDefenseBuff(current, profile.defense);
    const details = defenseChanges(current, next);
    if (details) changes.push({ label, lifetime, details });
    current = next;
  }

  if (presentation === "popover")
  {
    return (
      <Breakdown title="Rozbicie obrony" presentation={presentation}>
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Profil zapisany</p>
          <p className="font-medium">{base.name}</p>
          <p className="text-xs text-muted-foreground">{defenseSummary(base, "full")}</p>
        </div>
        {changes.length > 0 && (
          <ul className="space-y-2 border-t pt-3">
            {changes.map(({ label, lifetime, details }, index) => (
              <li key={index}>
                <p className="font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{[details, lifetime].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-2 rounded-lg border bg-muted/50 p-3">
          <p className="font-semibold">Obrona do rozliczenia</p>
          {bypassed ? <p className="text-xs text-muted-foreground">Ten rodzaj obrażeń pomija odporność i redukcję.</p> : (
            <>
              <dl className="grid grid-cols-2 gap-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Odporność</dt>
                  <dd className="font-semibold tabular-nums">{effective.resistance}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Redukcja</dt>
                  <dd className="font-semibold tabular-nums">{Math.max(0, calculateSelectedReduction(effective, type))}</dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">{defenseLayerSummary(effective, type)}</p>
            </>
          )}
          {children && <div className="space-y-1 border-t pt-2 text-xs text-muted-foreground">{children}</div>}
        </div>
      </Breakdown>
    );
  }

  return (
    <Breakdown title="Rozbicie obrony">
      <p>Profil zapisany ({base.name}): {defenseSummary(base, "full")}</p>
      {changes.map(({ label, lifetime, details }, index) => (
        <p key={index}>{label} · {details}{lifetime && <span className="text-muted-foreground"> ({lifetime})</span>}</p>
      ))}
      <p className="font-medium">Obrona do rozliczenia: {defenseSummary(effective, type)}</p>
      {children}
    </Breakdown>
  );
}
