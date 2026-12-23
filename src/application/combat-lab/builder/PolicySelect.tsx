"use client";

import { useId } from "react";
import { Label } from "@/common/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/common/components/ui/select";
import { policyOptions } from "./policyPresentation";

export function PolicySelect({ label, value, onChange, allowScriptedAndPlugins }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  allowScriptedAndPlugins?: boolean;
})
{
  const id = useId();
  const options = policyOptions(allowScriptedAndPlugins);
  const description = options.find(option => option.name === value)?.description;

  return (
    <div className="flex w-64 min-w-0 max-w-full flex-col gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} aria-describedby={description ? id + "-help" : undefined} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(option => <SelectItem key={option.name} value={option.name}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {description && <p id={id + "-help"} className="text-xs text-muted-foreground">{description}</p>}
    </div>
  );
}
