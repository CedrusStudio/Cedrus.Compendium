"use client";

import type { Character } from "@/domain/characters/Character";
import type { CombatProfileSource } from "@/application/common/combat/combatProfileSources";
import { splitHealthDamage } from "@/domain/characters/combat/Health";
import BarrierCard from "./BarrierCard";
import { useCombatRound } from "./CombatRound";
import DefenseCard from "./DefenseCard";
import HealthCard from "./HealthCard";
import type { IncomingHitResult } from "./IncomingHitSheet";
import { barrierAvailable, type CombatVitalState, type VitalTotals } from "./combatVitalState";

type CombatVitalsProps =
{
  character: Pick<Character, "health" | "defenses" | "defaultDefenseId">;
  baseDefenses?: Character["defenses"];
  profileSources?: readonly CombatProfileSource[];
  staggered?: boolean;
  disabledGuards?: boolean;
  vitals: CombatVitalState;
  onVitalsChange: (vitals: VitalTotals) => () => void;
};

export default function CombatVitals({ character, baseDefenses, profileSources, staggered, disabledGuards, vitals, onVitalsChange }: CombatVitalsProps)
{
  const { inCombat, sessionId, resetCount, round, recordVital } = useCombatRound();
  const hp = vitals.hp.balance;
  const barrier = barrierAvailable(vitals.barrier);

  function changeVital(resource: keyof VitalTotals, value: number)
  {
    const next = { hp, barrier, [resource]: value };
    if (next.hp === hp && next.barrier === barrier) return;

    const undo = onVitalsChange(next);
    if (!inCombat) return;

    recordVital({ source: "manual", hpBefore: hp, hpAfter: next.hp, barrierBefore: barrier, barrierAfter: next.barrier, undo });
  }

  function applyDamage(hit: IncomingHitResult, bypassBarrier: boolean, undoDefense: () => void)
  {
    const { hpLoss, barrierLoss } = splitHealthDamage(hit.dealt, barrier, bypassBarrier);
    const next = { hp: hp - hpLoss, barrier: barrier - barrierLoss };
    const undoVitals = onVitalsChange(next);
    if (!inCombat) return;

    recordVital({
      source: "hit",
      hpBefore: hp,
      hpAfter: next.hp,
      barrierBefore: barrier,
      barrierAfter: next.barrier,
      incoming: hit.raw,
      reduced: hit.dealt,
      undo: () => {
        undoVitals();
        undoDefense();
      },
    });
  }

  return (
    <div className="grid gap-3 lg:grid-cols-5">
      <div className="grid min-w-0 gap-3 lg:col-span-3 lg:grid-rows-2">
        <HealthCard health={character.health} pool={vitals.hp} onChange={value => changeVital("hp", value)} />
        <BarrierCard pool={vitals.barrier} onChange={value => changeVital("barrier", value)} />
      </div>
      <div className="flex min-w-0 lg:col-span-2">
        <DefenseCard
          key={resetCount}
          defenses={character.defenses}
          baseDefenses={baseDefenses}
          profileSources={profileSources}
          defaultDefenseId={character.defaultDefenseId}
          round={inCombat ? round : undefined}
          sessionKey={`${sessionId}:${inCombat}`}
          staggered={staggered}
          disabledGuards={disabledGuards}
          onApplyDamage={applyDamage}
        />
      </div>
    </div>
  );
}
