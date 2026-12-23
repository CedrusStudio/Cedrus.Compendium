/**
 * The machine-readable form of a stance/state ("postawa"/"stan"): the existing
 * `Mode` (name, grade, description, tags, effects) grouped into RANK FAMILIES.
 *
 * A stance library holds each rank as a separate record (e.g. "Ciężka Tarcza"
 * g1/g2/g3). "Raising the rank by 1" swaps to the grade+1 sibling's effects
 * (engine-model-gaps §1), so the simulation needs the whole family — not just
 * the active record. A `ModeFamily` bundles a name's variants keyed by grade.
 */

import { projectWarriorMode, type ModeSlot } from "./warriorModes";
import { reviewedWarlord } from "@/domain/characters/combat/warlord";
import type { Mode } from "@/domain/characters/combat/Mode";
import type { Effect } from "@/domain/combat-lab/effects/Effect";

export type ModeDefinition = Mode &
{
  effects: Effect[];
};

/** One stance/state name with its rank variants (effects keyed by grade). */
export type ModeFamily =
{
  name: string;
  /** Effects for each authored grade of this name. */
  variantsByGrade: Record<number, Effect[]>;
  /** Sorted list of the grades that exist (ascending). */
  grades: number[];
  warlordGrades?: number[];
  /** Union of the tags across the family's records — read by tag bans (Amok). */
  tags: string[];
};

/**
 * Lift a `Mode` to a `ModeDefinition`. A mode explicitly marked
 * `simulatable === false` (or with no authored effects) is lifted with an empty
 * list — present in the library but mechanically inert, exactly like maneuvers.
 */
export function toModeDefinition(mode: Mode): ModeDefinition
{
  const effects = mode.simulatable === false ? [] : (mode.effects ?? []);
  return { ...mode, effects };
}

/**
 * Group a flat list of modes (all grades of possibly several names) into rank
 * families keyed by name. Effects are taken from each record's authored effects
 * (empty for unsupported / unauthored). Higher grades overwrite lower ones only
 * if a name/grade pair repeats (last write wins; libraries have one per pair).
 */
export function groupModeFamilies(modes: Mode[], slot?: ModeSlot): ModeFamily[]
{
  const byName = new Map<string, Record<number, Effect[]>>();
  // Tags are collected across the whole family: a ban targets the NAME (Amok
  // forbids defensive stances), and ranks of one stance share their character
  // even when a single record was tagged sloppily.
  const tagsByName = new Map<string, Set<string>>();
  const reviewed: number[] = [];

  for (const mode of modes)
  {
    const def = toModeDefinition(mode);
    const variants = byName.get(mode.name) ?? {};
    if (mode.name === "Postawa Wojmistrza")
    {
      if (mode.grade in variants)
      {
        const index = reviewed.indexOf(mode.grade);
        if (index >= 0) reviewed.splice(index, 1);
      }
      else if (mode.simulatable !== false && reviewedWarlord(mode)) reviewed.push(mode.grade);
    }
    const projected = slot && projectWarriorMode(slot, mode);
    // Duplicate library ranks must not silently decide a reviewed projection by result order.
    variants[mode.grade] = slot && mode.grade in variants ? [] : projected ?? def.effects;
    byName.set(mode.name, variants);

    const tags = tagsByName.get(mode.name) ?? new Set<string>();
    for (const tag of mode.tags ?? []) tags.add(tag);
    tagsByName.set(mode.name, tags);
  }

  return [...byName.entries()].map(([name, variantsByGrade]) => ({
    name,
    variantsByGrade,
    grades: Object.keys(variantsByGrade).map(Number).sort((a, b) => a - b),
    tags: [...(tagsByName.get(name) ?? [])],
    ...(name === "Postawa Wojmistrza" && { warlordGrades: reviewed }),
  }));
}

/**
 * The effects that apply for a family at an EFFECTIVE grade: the requested
 * grade, clamped to the highest authored variant at or below it, else the
 * lowest available. Used when a rank-up pushes past the top of the ladder.
 *
 * Takes only the rank ladder, not a whole `ModeFamily`: the engine assembles
 * these on the fly from a `SnapshotMode` (which carries no `grades` array), and
 * demanding fields this function never reads — `tags` — would force every call
 * site to fabricate them.
 */
export function variantEffectsAt(family: Pick<ModeFamily, "variantsByGrade" | "grades">, grade: number): Effect[]
{
  const selected = variantGradeAt(family.grades, grade);
  return selected === undefined ? [] : family.variantsByGrade[selected] ?? [];
}

/** Use the highest authored grade at or below the requested one, or the lowest authored grade. */
export function variantGradeAt(grades: readonly number[], requested: number): number | undefined
{
  return grades.findLast(grade => grade <= requested) ?? grades[0];
}
