import { reviewedWarlord, revisedWarlordDescription } from "@/domain/characters/combat/warlord";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { warriorModeRank, type ModeSlot } from "@/domain/combat-lab/effects/warriorModes";
import type { Effect, StatBuffEffect } from "@/domain/combat-lab/effects/Effect";
import { canonicalJson } from "@/domain/data-quality/dataChangeSet";
import { modeEditorial, unsupportedMode } from "./modesEditorial";

type Model = "Stance" | "State";
type Candidate = { description: string; effects: Effect[] };
type Stats = Omit<StatBuffEffect, "type" | "mode" | "duration">;

const sign = (value: number) => value < 0 ? `−${-value}` : `+${value}`;

function staticStance(name: string, grade: number, original: string): Candidate | undefined
{
  function match(source: string, description: string, stats: Stats): Candidate | undefined
  {
    if (original !== source && original !== description) return;
    return { description, effects: [{ type: "stat", mode: "self", duration: 0, ...stats }] };
  }

  if (grade < 1) return;
  switch (name)
  {
    case "Ciężka Tarcza":
      if (grade <= 4) return match(`Odejmuje ${grade} blokowania, dodaje ${grade} odporności.`,
        `Blokowanie −${grade}. Odporność +${grade}.`, { block: -grade, resistance: grade });
      break;
    case "Postawa Dzentelmena":
    {
      const fencing = [1, 1, 2, 2, 2][grade - 1];
      if (fencing === undefined) return;
      const reflex = [0, 1, 1, 2, 2][grade - 1]!;
      const artifice = [0, 0, 0, 1, 2][grade - 1]!;
      const source = `Zwiększa fechtunek o ${fencing}` + (reflex ? `, zwiększa refleks o ${reflex}` : "") +
        (artifice ? `, zwiększa fortel o ${artifice}` : "") + ".";
      const description = `Fechtunek +${fencing}.` + (reflex ? ` Refleks +${reflex}.` : "") +
        (artifice ? ` Fortel +${artifice}.` : "");
      return match(source, description, { fencing, ...(reflex && { reflex }), ...(artifice && { artifice }) });
    }
    case "Postawa Lisa":
    {
      const penalty = [1, 1, 2, 3, 3][grade - 1];
      if (penalty !== undefined) return match(`Zwiększa fortel o ${grade}, zmniejsza fechtunek o ${penalty}.`,
        `Fortel +${grade}. Fechtunek −${penalty}.`, { artifice: grade, fencing: -penalty });
      break;
    }
    case "Postawa Ratera":
    {
      const penalty = [1, 2, 4, 6][grade - 1];
      if (penalty !== undefined) return match(`Zwiększa fechtunek o ${grade}, zmniejsza fortel o ${penalty}.`,
        `Fechtunek +${grade}. Fortel −${penalty}.`, { fencing: grade, artifice: -penalty });
      break;
    }
    case "Postawa Spokoju":
      if (grade <= 3) return match(`Zwiększa wole o ${grade}.`, `Wola +${grade}.`, { willpower: grade });
      break;
    case "Postawa Szermierska":
      if (grade <= 4) return match(`Zwiększa fechtunek i fortel o ${grade}.`,
        `Fechtunek +${grade}. Fortel +${grade}.`, { fencing: grade, artifice: grade });
      break;
    case "Postawa Szopa":
      if (grade <= 4) return match(`Zwiększa uniki o ${grade}.`, `Uniki +${grade}.`, { dodge: grade });
      break;
    case "Postawa Mędrca":
      if (grade === 1) return match("Zwiększa wole o 1.", "Wola +1.", { willpower: 1 });
      break;
    case "Postawa Szulera":
    {
      if (grade > 4) return;
      const damage = grade - 1;
      const source = `Zwiększa fortel o ${grade + 1}, zmniejsza refleks o ${grade}` +
        (damage ? `, dodaje ${damage} obrażeń.` : ".");
      const description = `Fortel +${grade + 1}. Refleks −${grade}.` +
        (damage ? ` Obrażenia +${damage}, raz na trafiony atak fizyczny. Premia nie obejmuje czarów.` : "");
      return match(source, description, { artifice: grade + 1, reflex: -grade, ...(damage && { physicalDamage: damage }) });
    }
  }
}

function reviewedDescription(name: string, stat: StatBuffEffect): string
{
  switch (name)
  {
    case "Postawa Defensywna":
      return `Odporność ${sign(stat.resistance!)}. Obrażenia ataku fizycznego ${sign(stat.physicalDamage!)}.`;
    case "Postawa Ofensywna":
      return `Obrażenia ataku fizycznego ${sign(stat.physicalDamage!)}. Dostępna redukcja ${sign(stat.reductionBonus!)} do minimum zera.`;
    case "Postawa Pełna Defensywna":
      return `Redukcja ${sign(stat.reductionBonus!)}. Odporność ${sign(stat.resistance!)}. ` +
        "Zakaz ataków, ofensywnych manewrów i ofensywnych zaklęć. Postawa nie pozwala odpoczywać.";
    case "Postawa Fechmistrza":
      return `Fechtunek ${sign(stat.fencing!)}.`;
    case "Postawa Kruka":
      return `Fortel ${sign(stat.artifice!)}.`;
    case "Ostrość Umysłu":
      return `Obrażenia ataku fizycznego ${sign(stat.physicalDamage!)}.`;
    case "Defensywny Rytm":
      return `Działa podczas walki bez używanej tarczy. Parowanie ${sign(stat.parry!)}. Testy Fechtunku ${sign(stat.fencingTest!)}.`;
    case "Wir Walki":
      return `Siła ${sign(stat.strength!)}. Budowa ${sign(stat.constitution!)}. ` +
        `Dostępna redukcja ${sign(stat.reductionBonus!)}. Zakaz postaw defensywnych.`;
    default:
      throw new Error(`Missing editorial wording for the reviewed mode ${name}.`);
  }
}

function requirementKeys(value: unknown[]): string[]
{
  return value.map(canonicalJson).sort();
}

function reviewedCandidate(
  slot: ModeSlot, name: string, grade: number, description: string, row: Record<string, unknown>,
): Candidate | undefined
{
  const rank = warriorModeRank(slot, name, grade);
  if (!rank || rank.text !== description) return;
  const requirements = row.structuredRequirements ?? [];
  if (!Array.isArray(requirements) ||
    canonicalJson(requirementKeys(requirements)) !== canonicalJson(requirementKeys(rank.requirements)) ||
    (row.replaces != null && (!Array.isArray(row.replaces) || row.replaces.length > 0))) return;
  const stat = rank.effects.find(effect => effect.type === "stat");
  if (stat) return { description: reviewedDescription(name, stat), effects: rank.effects };
}

/** Propose changed catalog fields. A mapping always carries the complete authoring tuple. */
export function modePatch(model: Model, row: Record<string, unknown>): Record<string, unknown>
{
  const { name, grade, description, effects, simulatable, unsupportedReason } = row;
  if (typeof name !== "string" || typeof grade !== "number" || !Number.isInteger(grade) ||
    typeof description !== "string" || !description.trim() ||
    simulatable != null || unsupportedReason != null || (effects != null && (!Array.isArray(effects) || effects.length > 0)))
    return {};
  const slot = model === "Stance" ? "stance" : "state";
  if (slot === "stance" && name === "Postawa Wojmistrza")
  {
    const revised = revisedWarlordDescription(grade);
    return revised && revised !== description && reviewedWarlord({ name, grade, description })
      ? { description: revised } : {};
  }
  const reviewed = warriorModeRank(slot, name, grade);
  const candidate = reviewed ? reviewedCandidate(slot, name, grade, description, row)
    : slot === "stance" ? staticStance(name, grade, description) : undefined;
  if (reviewed && !candidate) return {};
  if (candidate) return {
    ...(candidate.description !== description && { description: candidate.description }),
    effects: effectsAuthoringSchema.parse(candidate.effects),
    simulatable: true,
    unsupportedReason: null,
  };

  const edited = modeEditorial(model, name, grade, description);
  const reason = unsupportedMode(model, name, grade);
  return {
    ...(edited !== description && { description: edited }),
    ...(reason && { effects: [], simulatable: false, unsupportedReason: reason }),
  };
}
