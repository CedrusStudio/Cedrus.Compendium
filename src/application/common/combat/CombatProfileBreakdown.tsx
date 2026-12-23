import type { ReactNode } from "react";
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

function Breakdown({ title, children }: { title: string; children: ReactNode })
{
  return (
    <details className="w-full space-y-1 rounded-md border p-2 text-left text-xs">
      <summary className="cursor-pointer font-medium">{title}</summary>
      <p className="text-muted-foreground">Profil zapisany traktujemy jako sumę wpisaną ręcznie. Premie już w nim ujęte są częścią tej sumy.</p>
      {children}
    </details>
  );
}

export function OffenseProfileBreakdown({ base, preparation, sources, effective, children }: {
  base: Offense;
  preparation?: { offense: Offense; label: string };
  sources: readonly CombatProfileSource[];
  effective: Offense;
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
    <Breakdown title="Rozbicie obrażeń">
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

function defenseSummary(defense: Defense, type: ReductionType): string
{
  const layers = layersByReduction[type].map(([key, label]) => `${label} ${defense[key]}`).join(" + ");
  return `odporność ${defense.resistance} · redukcja ${layers} = ${calculateSelectedReduction(defense, type)}`;
}

function defenseChanges(before: Defense, after: Defense): string
{
  const layers = [...defenseLayers, ["resistance", "odporność"], ["immunity", "niewrażliwość"]] as const;
  return layers.flatMap(([key, label]) =>
    before[key] !== after[key] ? [`${label} ${signed(after[key] - before[key])}`] : []).join(" · ");
}

export function DefenseProfileBreakdown({ base, sources, effective, type = "full", children }: {
  base: Defense;
  sources: readonly CombatProfileSource[];
  effective: Defense;
  type?: ReductionType;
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
