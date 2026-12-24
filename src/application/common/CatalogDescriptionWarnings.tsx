"use client";

import { useFormContext, useWatch } from "react-hook-form";
import type { RequirementEntityType } from "@/common/hooks/useEntityRequirements";
import { allowedCastTimes } from "@/domain/characters/Castable";
import { findCatalogDescriptionWarnings, type CatalogDescriptionWarning } from "@/domain/characters/catalogDescriptionMetadata";

const messages: Record<CatalogDescriptionWarning, string> = {
  "copied-header": "Opis wygląda na skopiowany nagłówek. Sprawdź, czy potrzebne informacje są już w polach formularza.",
  "action-repeat": "Opis powtarza rodzaj akcji z formularza.",
  "action-conflict": "Rodzaj akcji w opisie różni się od wybranego w formularzu.",
  "cooldown-repeat": "Opis powtarza odnowienie lub limit użycia wynikający z formularza.",
  "cooldown-conflict": "Odnowienie lub limit użycia w opisie różni się od wartości w formularzu.",
  "price-repeat": "Opis powtarza cenę z formularza.",
  "price-conflict": "Cena w opisie różni się od wartości w formularzu.",
};

function readNumericField(value: unknown): number | undefined
{
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim()) return Number(value);
  return undefined;
}

export default function CatalogDescriptionWarnings({ pathPrefix = "", entityType }: {
  pathPrefix?: string;
  entityType?: RequirementEntityType;
})
{
  const { control } = useFormContext();
  const watchesTiming = entityType === "spells" || entityType === "maneuvers";
  const [description, name, grade, price, action, cooldown] = useWatch({
    control,
    name: [
      pathPrefix + "description",
      pathPrefix + "name",
      pathPrefix + "grade",
      pathPrefix + "price",
      ...(watchesTiming ? [pathPrefix + "castTime", pathPrefix + "cooldown"] : []),
    ],
    exact: true,
  });
  const warnings = findCatalogDescriptionWarnings({
    description: typeof description === "string" ? description : "",
    name: typeof name === "string" ? name : "",
    grade: readNumericField(grade),
    price: readNumericField(price),
    castTime: allowedCastTimes.find(value => value === action),
    cooldown: readNumericField(cooldown),
  });

  return (
    <div aria-live="polite">
      {warnings.length > 0 && (
        <ul className="list-disc space-y-1 break-words rounded-md border border-amber-500/60 bg-amber-500/10 py-2 pl-6 pr-3 text-sm">
          {warnings.map(warning => <li key={warning}>{messages[warning]}</li>)}
        </ul>
      )}
    </div>
  );
}
