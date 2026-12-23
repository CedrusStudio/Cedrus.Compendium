import { z } from "zod";
import { allowedCastTimes } from "@/domain/characters/Castable";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import { effectSchema } from "@/domain/combat-lab/effects/effectSchema";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { toManeuverDefinition, type ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { graspingClawsDescription, usesClaws } from "@/domain/combat-lab/engine/graspingClaws";
import { duelManeuver as projectManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { revisedWarriorManeuverDescription } from "@/domain/combat-lab/engine/warriorManeuverDescriptions";
import { canonicalJson } from "@/domain/data-quality/dataChangeSet";
import { requirementsSchema } from "@/persistence/schemas/requirementSchema";
import { normalizeManeuverDescription } from "./maneuvers-editorial";
import {
  constantDefense, ethereality, felineInstinct, incompleteManeuverMapping, manualManeuverReason,
  projectedDescription, reviewedDodge,
} from "./maneuvers-rules";

// The immutable two-pass catalog is the input to the later warrior study.
// Exclude the additional snapshot projections when reproducing that input.
function duelManeuver(definition: ManeuverDefinition, claws = false)
{
  return projectManeuver(definition, claws, true);
}

type Support = "reviewed-rule" | "authored" | "manual" | "unassessed";
type Content = {
  description: string;
  effects?: Effect[];
  simulatable?: boolean;
  unsupportedReason?: string | null;
};

const rowFields = z.object({
  id: z.string().min(1), name: z.string().min(1), grade: z.int().min(0),
  description: z.string(), castTime: z.enum(allowedCastTimes), cooldown: z.int().nullish(),
  price: z.number(), tags: z.array(z.string()), replaces: z.array(z.string()).nullish(),
  structuredRequirements: z.unknown(), effects: z.unknown(), simulatable: z.boolean().nullish(),
  unsupportedReason: z.string().nullish(),
});

export function readCatalogManeuver(row: Record<string, unknown>)
{
  const source = rowFields.parse(row);
  const requirements = requirementsSchema.safeParse(source.structuredRequirements ?? []);
  const effects = z.array(effectSchema).safeParse(source.effects ?? []);
  const definition = toManeuverDefinition({
    id: source.id, name: source.name, grade: source.grade, description: source.description,
    castTime: source.castTime, cooldown: source.cooldown ?? undefined, price: source.price, tags: source.tags,
    replaces: source.replaces ?? undefined, structuredRequirements: requirements.success ? requirements.data : undefined,
    effects: effects.success ? effects.data : undefined, simulatable: source.simulatable ?? undefined,
    unsupportedReason: source.unsupportedReason ?? undefined,
  });
  return { definition, valid: requirements.success && effects.success };
}

export function maneuverProjection(definition: ManeuverDefinition, claws = false)
{
  const projected = duelManeuver(definition, claws);
  return {
    marker: projected.warrior ?? null,
    effects: projected.effects,
    unsupported: projected.simulatable === false,
    reason: projected.unsupportedReason ?? null,
  };
}

function supported(description: string, effects: Effect[]): Content
{
  return { description, effects: effectsAuthoringSchema.parse(effects), simulatable: true, unsupportedReason: null };
}

function manual(description: string, reason: string): Content
{
  return { description, effects: [], simulatable: false, unsupportedReason: reason };
}

function classify(definition: ManeuverDefinition, valid: boolean): { content: Content; support: Support; reason?: string }
{
  const { name, grade } = definition;
  const normalized = normalizeManeuverDescription(name, grade, definition.description);
  if (!valid)
    return { content: { description: normalized }, support: "unassessed",
      reason: "Zapis wymagań lub efektów wymaga odrębnej weryfikacji struktury." };

  const current = duelManeuver(definition);
  if (current.warrior)
  {
    const description = revisedWarriorManeuverDescription(current.warrior, grade) ?? current.description;
    const projected = duelManeuver({ ...definition, description });
    if (canonicalJson(maneuverProjection(definition)) !== canonicalJson(maneuverProjection({ ...definition, description })))
      return { content: { description: definition.description }, support: "reviewed-rule",
        reason: "Zachowano rozpoznawany opis. Proponowane brzmienie wymaga potwierdzenia warunków zapisanej rangi." };
    return { content: { description }, support: "reviewed-rule", reason: projected.unsupportedReason };
  }

  if (name === "Chwytne Szpony")
  {
    const claws = duelManeuver(definition, true);
    if (claws.effects.some(usesClaws))
      return { content: supported(graspingClawsDescription, claws.effects), support: "reviewed-rule",
        reason: "Wymaga zadeklarowania szponów dla wybranego profilu walki wręcz." };
  }

  const mapped = ethereality(definition) ?? felineInstinct(definition) ?? reviewedDodge(definition) ?? constantDefense(definition);
  if (mapped)
    return { content: supported(mapped.description, mapped.effects), support: "authored" };

  if (current.simulatable === false)
  {
    const clarification = name === "Zmiażdżenie" && definition.unsupportedReason === "brak implementacji efektu"
      ? "Reguła wymusza obrażenia krytyczne niezależnie od wyniku rzutu. Silnik nie rozlicza tej zamiany." : undefined;
    const explicit = definition.simulatable === false && !definition.effects.length && definition.unsupportedReason?.trim();
    const reason = clarification ?? (explicit || current.unsupportedReason || "Manewr wymaga osobnego rozliczenia.");
    return { content: manual(normalized, reason), support: "manual", reason };
  }

  if (!definition.hardRequirements.length && current.effects.length && current.effects !== definition.effects)
    return { content: supported(projectedDescription(definition), current.effects), support: "authored" };

  const incompleteReason = incompleteManeuverMapping(definition);
  if (incompleteReason)
    return { content: manual(normalized, incompleteReason), support: "manual", reason: incompleteReason };

  if (definition.effects.length)
    return { content: { description: normalized }, support: "authored" };

  const reason = manualManeuverReason(normalized);
  if (reason) return { content: manual(normalized, reason), support: "manual", reason };

  return { content: { description: normalized }, support: "unassessed",
    reason: "Do przeglądu kompletnego wyzwalacza, skutku i czasu. Opis nie został zamieniony na przybliżony efekt." };
}

export function reviewCatalogManeuver(row: Record<string, unknown>)
{
  const { definition, valid } = readCatalogManeuver(row);
  const { content, support, reason } = classify(definition, valid);
  if (content.description.length > 1000 && content.description !== definition.description)
    throw new Error("The normalized maneuver description exceeds the review contract.");
  const patch: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(content))
    if (canonicalJson(value ?? null) !== canonicalJson(row[field] ?? null)) patch[field] = value;
  return { patch, support, reason };
}

/** Return only changed catalog content fields. Identity and learning metadata stay at the source. */
export function maneuverPatch(row: Record<string, unknown>): Record<string, unknown>
{
  return reviewCatalogManeuver(row).patch;
}
