"use client";

import { displayedText } from "@/common/translations";
import { barrierAvailable, type VitalPool } from "./combatVitalState";
import VitalCard from "./VitalCard";

type BarrierCardProps = {
  pool: VitalPool;
  onChange: (value: number) => void;
  onReset: () => void;
};

export default function BarrierCard({ pool, onChange, onReset }: BarrierCardProps)
{
  return <VitalCard title={displayedText.barrier} resource="barierę" pool={pool} value={barrierAvailable(pool)} minimum={0} onChange={onChange} onReset={onReset} />;
}
