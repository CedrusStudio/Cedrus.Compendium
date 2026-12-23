"use client";

import { useEffect, useState } from "react";
import type { Character } from "@/domain/characters/Character";
import type { CombatProfileSource } from "@/application/common/combat/combatProfileSources";
import { calculateTotalHealth, splitHealthDamage } from "@/domain/characters/combat/Health";
import BarrierCard from "./BarrierCard";
import DefenseCard from "./DefenseCard";
import HealthCard from "./HealthCard";

type CombatVitalsProps =
{
  character: Pick<Character, "health" | "characteristics" | "attributes" | "defenses" | "defaultDefenseId">;
  baseDefenses?: Character["defenses"];
  profileSources?: readonly CombatProfileSource[];
  round: number;
  staggered?: boolean;
  disabledGuards?: boolean;
  onVitalsChange?: (vitals: { hp: number; barrier: number }) => void;
};

export default function CombatVitals({ character, baseDefenses, profileSources, round, staggered, disabledGuards, onVitalsChange }: CombatVitalsProps)
{
  const [healthIncrease, setHealthIncrease] = useState(0);
  const [barrierIncrease, setBarrierIncrease] = useState(0);
  const [hpDamage, setHpDamage] = useState(0);
  const [barrierDamage, setBarrierDamage] = useState(0);
  const hp = calculateTotalHealth(character.health, character.characteristics.constitution, character.attributes.fortitude) + healthIncrease - hpDamage;
  const barrier = Math.max(0, character.health.barrier + barrierIncrease - barrierDamage);

  useEffect(() =>
  {
    onVitalsChange?.({ hp, barrier });
  }, [hp, barrier, onVitalsChange]);

  function applyDamage(amount: number, bypassBarrier: boolean)
  {
    const { hpLoss, barrierLoss } = splitHealthDamage(amount, barrier, bypassBarrier);
    setHpDamage(previous => previous + hpLoss);
    setBarrierDamage(previous => previous + barrierLoss);
  }

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-5 gap-3">
      <div className="flex flex-col gap-2 lg:col-span-3">
        <HealthCard
          health={character.health}
          constitution={character.characteristics.constitution}
          fortitude={character.attributes.fortitude}
          healthIncrease={healthIncrease}
          onHealthIncreaseChange={setHealthIncrease}
          damageTaken={hpDamage}
          onDamageTakenChange={setHpDamage}
        />
        <BarrierCard
          health={character.health}
          barrierIncrease={barrierIncrease}
          onBarrierIncreaseChange={setBarrierIncrease}
          damageTaken={barrierDamage}
          onDamageTakenChange={setBarrierDamage}
        />
      </div>
      <div className="lg:col-span-2 flex w-full">
        <DefenseCard
          defenses={character.defenses}
          baseDefenses={baseDefenses}
          profileSources={profileSources}
          defaultDefenseId={character.defaultDefenseId}
          round={round}
          staggered={staggered}
          disabledGuards={disabledGuards}
          onApplyDamage={applyDamage}
        />
      </div>
    </div>
  );
}
