"use client";

import type { ReactNode } from "react";
import { DataCard } from "@/common/components/cards/DataCard";
import { Field } from "@/common/components/fields";
import { displayedText } from "@/common/translations";
import type { VitalPool } from "./combatVitalState";
import ResourceControls from "./ResourceControls";

type VitalCardProps = {
  title: string;
  resource: "zdrowie" | "barierę";
  pool: VitalPool;
  value: number;
  minimum?: number;
  details?: ReactNode;
  icon?: ReactNode;
  onChange: (value: number) => void;
  onReset: () => void;
};

export default function VitalCard({ title, resource, pool, value, minimum, details, icon, onChange, onReset }: VitalCardProps)
{
  const canReset = pool.balance !== pool.base || pool.increase !== 0 || pool.damageTaken !== 0;
  const correction = value - (pool.base + pool.increase - pool.damageTaken);

  return (
    <DataCard
      title={title}
      icon={icon}
      variant="muted"
      className="gap-2 py-3"
      headerClassName="place-items-center"
      contentClassName="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-3"
    >
      <div role="group" aria-label={title} className="flex w-36 max-w-full flex-wrap items-center justify-center text-lg font-semibold tabular-nums" aria-live="polite">
        <Field value={value} valueClassName="break-all">
          <Field.Value />
          <Field.Info>
            <div className="grid justify-items-start">
              <Field value={pool.base}>
                <Field.Label className="w-24">{displayedText.sum}</Field.Label>
                <Field.Value />
              </Field>
              <Field value={pool.increase} valueClassName="text-green-600">
                <Field.Label className="w-24">{displayedText.increase}</Field.Label>
                <Field.Value />
              </Field>
              <Field value={pool.damageTaken} valueClassName="text-red-500">
                <Field.Label className="w-24">{displayedText.damage}</Field.Label>
                <Field.Value />
              </Field>
              {correction !== 0 && (
                <Field value={correction}>
                  <Field.Label className="w-24">Korekta sumy</Field.Label>
                  <Field.Value />
                </Field>
              )}
            </div>
          </Field.Info>
        </Field>
        <span>/</span>
        <Field value={pool.base}>
          <Field.Value />
          {details && <Field.Info>{details}</Field.Info>}
        </Field>
      </div>
      <ResourceControls resource={resource} value={value} base={pool.base} minimum={minimum} onChange={onChange} onReset={onReset} canReset={canReset} />
    </DataCard>
  );
}
