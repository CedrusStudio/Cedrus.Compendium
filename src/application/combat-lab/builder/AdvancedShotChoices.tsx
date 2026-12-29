"use client";

import { useId } from "react";
import { Label } from "@/common/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/common/components/ui/select";
import type { WeaponSlot } from "@/domain/characters/combat/Offense";
import {
  defaultShotDieGrade, shotDieChoice, shotDieGrades, shotDiePenalty,
  type AdvancedShotProfile, type ChosenShot, type ShotRank,
} from "@/domain/combat-lab/engine/advancedShots";
import { selectDefaultOffense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { duelRuleNames } from "@/domain/combat-lab/engine/duelRules";

const ranks = [1, 2, 3] as const;
const romanRanks = ["I", "II", "III"] as const;

function ShotDieSelector({ maneuver, rank, profile, onChange }: {
  maneuver: ChosenShot;
  rank: ShotRank;
  profile?: AdvancedShotProfile;
  onChange: (profile: AdvancedShotProfile) => void;
})
{
  const id = useId();
  const choices = shotDieGrades(maneuver, rank);
  const field = maneuver === "jager" ? "jagerDieGrades" : "serialShotDieGrades";
  const selected = shotDieChoice(profile, maneuver, rank)?.grade ?? defaultShotDieGrade(maneuver, rank);
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {duelRuleNames[maneuver]} {romanRanks[rank - 1]} · widmowa kość obrażeń
      </Label>
      <Select value={String(selected)} onValueChange={value => {
        const grade = Number(value);
        if (choices.includes(grade)) onChange({ ...profile, [field]: { ...profile?.[field], [rank]: grade } });
      }}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>
          {choices.map(grade => {
            const penalty = shotDiePenalty(maneuver, rank, grade);
            return <SelectItem key={grade} value={String(grade)}>k{grade * 2} · {penalty ? `−${penalty} do trafienia` : "bez kary"}</SelectItem>;
          })}
        </SelectContent>
      </Select>
    </div>
  );
}

function SensibleWeaponSelector({ profile, onChange }: {
  profile?: AdvancedShotProfile;
  onChange: (profile: AdvancedShotProfile) => void;
})
{
  const id = useId();
  const weapons: Record<WeaponSlot, string> = { leadingWeapon: "Broń główna", secondaryWeapon: "Broń dodatkowa" };
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">Rozsądny Strzał · kość broni</Label>
      <Select value={profile?.sensibleShotWeapon ?? "auto"} onValueChange={value => {
        const sensibleShotWeapon = value === "leadingWeapon" || value === "secondaryWeapon" ? value : undefined;
        onChange({ ...profile, sensibleShotWeapon });
      }}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">Automatycznie (największy zysk)</SelectItem>
          <SelectItem value="leadingWeapon">{weapons.leadingWeapon}</SelectItem>
          <SelectItem value="secondaryWeapon">{weapons.secondaryWeapon}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function AdvancedShotChoices({ snapshot, onChange }: {
  snapshot: CombatantSnapshot;
  onChange: (profile: AdvancedShotProfile) => void;
})
{
  const offense = selectDefaultOffense(snapshot);
  if (snapshot.attackKind !== "rangedPhysical" || !offense) return null;
  const hasManeuver = (marker: ChosenShot | "sensibleShot", rank: ShotRank) =>
    snapshot.maneuvers.some(maneuver => maneuver.warrior === marker && maneuver.grade === rank && maneuver.simulatable !== false);
  const profile = snapshot.advancedShots;
  const chooseSensible = hasManeuver("sensibleShot", 1) &&
    offense.leadingWeapon.amount > 0 && offense.leadingWeapon.grade > 0 &&
    !!offense.secondaryWeapon && offense.secondaryWeapon.amount > 0 && offense.secondaryWeapon.grade > 0;
  const choices = (["jager", "serialShot"] as const).flatMap(maneuver => ranks
    .filter(rank => hasManeuver(maneuver, rank) && shotDieGrades(maneuver, rank).length > 1)
    .map(rank => ({ maneuver, rank })));

  return (
    <>
      {choices.map(({ maneuver, rank }) => (
        <ShotDieSelector key={`${maneuver}-${rank}`} maneuver={maneuver} rank={rank}
          profile={profile} onChange={onChange} />
      ))}
      {chooseSensible && <SensibleWeaponSelector profile={profile} onChange={onChange} />}
    </>
  );
}
