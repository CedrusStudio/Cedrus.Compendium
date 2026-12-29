"use client";

import type { Health } from "@/domain/characters/combat/Health";
import { Field } from "@/common/components/fields";
import { displayedText } from "@/common/translations";
import { Badge } from "@/ui/badge";
import type { VitalPool } from "./combatVitalState";
import VitalCard from "./VitalCard";

type HealthCardProps = {
  health: Health;
  pool: VitalPool;
  onChange: (value: number) => void;
  onReset: () => void;
};

export default function HealthCard({ health, pool, onChange, onReset }: HealthCardProps)
{
  return (
    <VitalCard
      title={displayedText.health}
      resource="zdrowie"
      pool={pool}
      value={pool.balance}
      onChange={onChange}
      onReset={onReset}
      icon={
        <Badge
          variant="outline"
          className="font-mono uppercase"
          aria-label={`${displayedText.recoveryLevel}: ${health.recoveryLevel}`}
          title={displayedText.recoveryLevel}
        >
          PL {health.recoveryLevel}
        </Badge>
      }
      details={
        <div className="grid justify-items-start">
          {Object.entries(health)
            .filter(([name]) => name !== "barrier")
            .map(([name, value]) => (
              <Field key={name} value={value}>
                <Field.Label className="w-30">{displayedText[name as keyof typeof displayedText]}</Field.Label>
                <Field.Value />
              </Field>
            ))}
        </div>
      }
    />
  );
}
