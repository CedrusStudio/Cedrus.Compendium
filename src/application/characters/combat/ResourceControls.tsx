"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/tooltip";

type ResourceControlsProps = {
  resource: string;
  value: number;
  base: number;
  minimum?: number;
  onChange: (value: number) => void;
  onReset?: () => void;
  canReset?: boolean;
};

export default function ResourceControls({
  resource, value, base, minimum = -Infinity, onChange, onReset, canReset = value !== base,
}: ResourceControlsProps)
{
  const [amount, setAmount] = useState("1");
  const delta = Number(amount);
  const valid = /^\d+$/.test(amount) && Number.isSafeInteger(delta) && delta > 0;
  const minus = Math.max(minimum, value - delta);
  const plus = Math.max(minimum, value + delta);
  const resetLabel = `Przywróć ${resource} do ${base}`;

  function apply(next: number)
  {
    onChange(next);
    setAmount("1");
  }

  function reset()
  {
    if (onReset) onReset();
    else onChange(base);
    setAmount("1");
  }

  return (
    <div className="flex min-w-0 max-w-full items-center justify-center gap-1">
      <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`Odejmij ${resource}`} disabled={!valid || !Number.isSafeInteger(minus)} onClick={() => apply(minus)}>−</Button>
      <Input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={`O ile zmienić ${resource}`}
        aria-invalid={!valid}
        className="h-11 w-13 bg-background px-1 text-center tabular-nums"
        value={amount}
        onFocus={event => event.currentTarget.select()}
        onChange={event => setAmount(event.target.value)}
      />
      <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`Dodaj ${resource}`} disabled={!valid || !Number.isSafeInteger(plus)} onClick={() => apply(plus)}>+</Button>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex shrink-0">
            <Button type="button" variant="outline" size="icon" className="size-11" aria-label={resetLabel} disabled={!canReset} onClick={reset}>
              <RotateCcw aria-hidden="true" />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{resetLabel}</TooltipContent>
      </Tooltip>
    </div>
  );
}
