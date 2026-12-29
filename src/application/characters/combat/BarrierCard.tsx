"use client";

import { displayedText } from "@/common/translations";
import { barrierAvailable, type VitalPool } from "./combatVitalState";
import VitalCard from "./VitalCard";

export default function BarrierCard({ pool, onChange }: { pool: VitalPool; onChange: (value: number) => void })
{
  return <VitalCard title={displayedText.barrier} resource="barierę" pool={pool} value={barrierAvailable(pool)} minimum={0} onChange={onChange} />;
}
