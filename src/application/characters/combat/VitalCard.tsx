"use client";

import { useState, type ReactNode } from "react";
import { DataCard } from "@/common/components/cards/DataCard";
import { Field } from "@/common/components/fields";
import { displayedText } from "@/common/translations";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import type { VitalPool } from "./combatVitalState";

type VitalCardProps = {
  title: string;
  resource: "zdrowie" | "barierę";
  pool: VitalPool;
  value: number;
  minimum?: number;
  details?: ReactNode;
  icon?: ReactNode;
  onChange: (value: number) => void;
};

export default function VitalCard({ title, resource, pool, value, minimum = -Infinity, details, icon, onChange }: VitalCardProps)
{
  const [amount, setAmount] = useState("1");
  const delta = Number(amount);
  const valid = /^\d+$/.test(amount) && Number.isSafeInteger(delta) && delta > 0;
  const minus = Math.max(minimum, value - delta);
  const plus = value + delta;
  const canSubtract = valid && Number.isSafeInteger(minus);
  const canAdd = valid && Number.isSafeInteger(plus);
  const correction = value - (pool.base + pool.increase - pool.damageTaken);

  function apply(value: number)
  {
    onChange(value);
    setAmount("1");
  }

  return (
    <DataCard
      title={title}
      icon={icon}
      variant="muted"
      className="gap-2 py-3"
      headerClassName="place-items-center"
      contentClassName="flex flex-col items-center justify-center gap-2 px-3 sm:flex-row sm:gap-4"
    >
      <div role="group" aria-label={title} className="flex min-w-0 flex-wrap items-center justify-center text-lg font-semibold tabular-nums" aria-live="polite">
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
      <div className="flex min-w-0 flex-col items-center gap-1">
        <div className="flex min-w-0 items-center gap-1">
          <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`Odejmij ${resource}`} disabled={!canSubtract} onClick={() => apply(minus)}>−</Button>
          <Input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            aria-label={`O ile zmienić ${resource}`}
            aria-invalid={!valid}
            className="h-11 w-16 bg-background text-center tabular-nums"
            value={amount}
            onFocus={event => event.currentTarget.select()}
            onChange={event => setAmount(event.target.value)}
          />
          <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`Dodaj ${resource}`} disabled={!canAdd} onClick={() => apply(plus)}>+</Button>
        </div>
        <div className="flex flex-wrap justify-center gap-x-3 break-all text-center text-xs tabular-nums text-muted-foreground" aria-live="polite">
          {canSubtract && <span>− → {minus}</span>}
          {canAdd && <span>+ → {plus}</span>}
        </div>
      </div>
    </DataCard>
  );
}
