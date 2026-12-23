import { allowedCastTimes } from "@/domain/characters/Castable";
import type { Mode } from "@/domain/characters/combat/Mode";
import { reviewComplexRule } from "@/domain/characters/combat/complexRules";
import { readWarriorPerks } from "@/domain/characters/combat/warriorPerks";
import { flattenEffects, type Effect } from "@/domain/combat-lab/effects/Effect";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { groupModeFamilies, type ModeFamily } from "@/domain/combat-lab/effects/ModeDefinition";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { projectWarriorMode, warriorModeRank, type ModeSlot } from "@/domain/combat-lab/effects/warriorModes";
import { usesClaws } from "@/domain/combat-lab/engine/graspingClaws";
import { duelManeuver, maneuverOmission, modeOmission } from "@/domain/combat-lab/engine/ruleCoverage";
import { selectMode } from "@/domain/combat-lab/engine/selectMode";
import { defensiveMartialRank } from "@/domain/combat-lab/engine/unarmed";
import { classify, type WarriorAssignmentAnomalies } from "./scope";
import type { Entry, Source } from "./source";
import type { CatalogKind, CatalogReview, ReviewRow } from "./types";

export type QualificationStatus = "automatic" | "partial" | "manual" | "out-of-scope";
type Basis = "reviewed-rule" | "authored-effects" | "hand-entered" | "none";
type Assessment = { status: QualificationStatus; basis: Basis; reasons: string[] };
type QualificationRow = Pick<ReviewRow, "kind" | "id" | "name" | "grade" | "scope"> & Assessment & {
  warriorAssignments: number;
};
type Distribution = Record<QualificationStatus, number>;
type Counts = { catalog: Distribution; warriorCatalog: Distribution; warriorAssignments: Distribution };

export type WarriorQualification = {
  rows: QualificationRow[];
  counts: Record<CatalogKind, Counts>;
  warriorAnomalies: Record<CatalogKind, WarriorAssignmentAnomalies>;
  limitations: string[];
};

function assessment(status: QualificationStatus, basis: Basis, ...reasons: string[]): Assessment
{
  return { status, basis, reasons };
}

function authored(row: ReviewRow, effects: Effect[]): Assessment
{
  const components = flattenEffects(effects);
  const logsOnly = (effect: Effect) => effect.type === "push" || effect.type === "pull" ||
    (effect.type === "resource" && effect.resource === "action");
  if (components.every(logsOnly))
    return assessment("out-of-scope", "authored-effects", "The duel logs these effects without applying movement or an action-resource change.");
  return assessment("partial", "authored-effects",
    "Effects pass the authoring schema and are retained by the duel. Their fidelity to the description requires semantic review.",
    ...row.effectNotes,
    ...row.complexRules.filter(rule => rule.status === "candidate").map(rule => rule.reason),
    ...(components.some(logsOnly) ? ["The duel logs movement or action-resource changes without applying them."] : []),
  );
}

function checkManeuver(entry: Entry, row: ReviewRow, mode: Mode): Assessment
{
  const { castTime, cooldown } = entry;
  const validTime = allowedCastTimes.find(time => time === castTime);
  if (!validTime || (cooldown != null && cooldown < 0))
    return assessment("manual", "none", "The action time or cooldown is invalid.");
  const definition = toManeuverDefinition({ ...mode, castTime: validTime, cooldown: cooldown ?? undefined });
  const prepared = duelManeuver(definition, true);
  const omission = maneuverOmission(prepared);
  if (omission)
  {
    const complex = reviewComplexRule("Maneuver", entry);
    if (prepared.warrior === "sweepingStrike")
      return assessment("manual", "reviewed-rule", omission);
    if (complex?.area === "group")
      return assessment("out-of-scope", "none", omission);
    return assessment("manual", "none", omission, ...row.effectNotes);
  }

  if (prepared.warrior === "guard" || prepared.warrior === "boxerGuard")
    return assessment("partial", "reviewed-rule",
      "Check the penalty manually when a standalone damage maneuver precedes the next physical weapon attack.");
  if (prepared.warrior === "preciseStrike" && entry.grade >= 3)
    return assessment("partial", "reviewed-rule",
      "The same use cannot reroll a new Cios za ciosem die created by rerolling the weapon die.");
  if (prepared.effects.some(usesClaws) && prepared.effects !== definition.effects)
    return assessment("automatic", "reviewed-rule", "Requires an explicitly declared claw attack on a melee profile.");
  if (prepared.warrior || prepared.effects !== definition.effects)
    return assessment("automatic", "reviewed-rule", "The current duel projection recognizes this rank.");
  return authored(row, prepared.effects);
}

function checkMode(entry: Entry, row: ReviewRow, mode: Mode, slot: ModeSlot, family: ModeFamily): Assessment
{
  const selected = selectMode(slot, family, entry.grade, "attack");
  const omission = modeOmission(selected);
  if (omission)
  {
    const reason = !selected.review && warriorModeRank(slot, mode.name, mode.grade)
      ? "The catalog rank does not meet the current mode projection or shares its name and rank with another record."
      : omission;
    return assessment("manual", "none", reason, ...row.effectNotes);
  }
  if (selected.review?.support === "partial")
    return assessment("partial", "reviewed-rule", selected.review.reason,
      "From rank II, the duel applies the declared damage or reduction split. Without a declaration both bonuses are omitted.");
  const projected = projectWarriorMode(slot, mode);
  if (!projected) return authored(row, selected.variantsByGrade[entry.grade]);
  if (projected.some(effect => effect.type === "forbidAction" && effect.action === "attack"))
    return assessment("partial", "reviewed-rule", "Attack restrictions are modeled. Rest has no duel action.");
  return assessment("automatic", "reviewed-rule", projected.some(effect => effect.type === "stat" && effect.requiresNoShield)
    ? "Requires an explicit no-shield declaration." : "The current duel mode projection recognizes this rank.");
}

function checkPerk(entry: Entry, row: ReviewRow): Assessment
{
  const event = reviewComplexRule("Perk", entry);
  if (event)
    return assessment(event.support === "modeled" ? "automatic" : event.support,
      event.support === "manual" ? "none" : "reviewed-rule", event.reason);

  const { greaterFencing, weaponFocus } = readWarriorPerks([entry]);
  if (greaterFencing)
    return assessment("partial", "hand-entered", "The application attributes the nominal rank to the existing sheet value. The entered base value and parry need review.");
  if (weaponFocus)
    return assessment("partial", "reviewed-rule", "The per-die bonus can be added to a selected physical weapon profile declared to omit it. Inclusion in an entered total requires review.");
  if (defensiveMartialRank([entry]))
    return assessment("partial", "reviewed-rule", "The duel adjusts parry for explicitly unarmed profiles. Inclusion in the entered total requires review.");
  return assessment("manual", row.perkAudit?.stage === "sheet" || row.perkAudit?.stage === "profile" ? "hand-entered" : "none",
    row.perkAudit?.note ?? "No recognized duel perk rule.");
}

function emptyDistribution(): Distribution
{
  return { automatic: 0, partial: 0, manual: 0, "out-of-scope": 0 };
}

function emptyCounts(): Counts
{
  return { catalog: emptyDistribution(), warriorCatalog: emptyDistribution(), warriorAssignments: emptyDistribution() };
}

/** Measure rank availability and resolved forward assignments on a source projection. */
export function buildQualification(source: Source, review: CatalogReview): WarriorQualification
{
  if (review.manifestSha256 !== source.manifestSha256 || review.rows.length !== source.entries.length)
    throw new Error("Coverage requires a review of the same snapshot projection");

  const byKind: Record<CatalogKind, Map<string, Entry>> = {
    Maneuver: new Map<string, Entry>(), Stance: new Map<string, Entry>(),
    State: new Map<string, Entry>(), Perk: new Map<string, Entry>(),
  };
  const modes = new Map<Entry, Mode>();
  for (const entry of source.entries)
  {
    byKind[entry.kind].set(entry.id, entry);
    if (entry.kind === "Perk") continue;
    const parsed = effectsAuthoringSchema.safeParse(entry.effects ?? []);
    modes.set(entry, {
      ...entry, effects: parsed.success ? parsed.data : undefined,
      simulatable: entry.simulatable ?? undefined,
      unsupportedReason: entry.unsupportedReason || undefined,
    });
  }
  const families = (kind: "Stance" | "State", slot: ModeSlot) => new Map(
    groupModeFamilies([...byKind[kind].values()].map(entry => modes.get(entry)!), slot)
      .map(family => [family.name, family]),
  );
  const stances = families("Stance", "stance");
  const states = families("State", "state");

  function qualify(entry: Entry, row: ReviewRow): Assessment
  {
    if (entry.kind === "Perk") return checkPerk(entry, row);
    if (entry.simulatable === false)
      return assessment("manual", "none", entry.unsupportedReason || "The catalog explicitly disables the rank.", ...row.effectNotes);
    if (row.mapping === "invalid" || entry.invalidRequirements)
      return assessment("manual", "none", "The stored effects or learning requirements do not pass validation.", ...row.effectNotes);
    const mode = modes.get(entry)!;
    if (entry.kind === "Maneuver") return checkManeuver(entry, row, mode);
    return entry.kind === "Stance"
      ? checkMode(entry, row, mode, "stance", stances.get(entry.name)!)
      : checkMode(entry, row, mode, "state", states.get(entry.name)!);
  }

  const counts: Record<CatalogKind, Counts> = { Maneuver: emptyCounts(), Stance: emptyCounts(), State: emptyCounts(), Perk: emptyCounts() };
  const rows = review.rows.map(row => {
    const { kind, id, name, grade, scope, warriors: warriorAssignments } = row;
    const entry = byKind[kind].get(id);
    if (!entry || entry.name !== name || entry.grade !== grade || entry.description !== row.description)
      throw new Error("Coverage rank does not match the reviewed snapshot projection");
    byKind[kind].delete(id);
    const result = qualify(entry, row);
    const count = counts[kind];
    count.catalog[result.status]++;
    if (warriorAssignments) count.warriorCatalog[result.status]++;
    count.warriorAssignments[result.status] += warriorAssignments;
    return { kind, id, name, grade, scope, warriorAssignments, ...result };
  });

  const { warriorAnomalies } = classify(source);
  return {
    rows, counts,
    warriorAnomalies: {
      Maneuver: warriorAnomalies.get("Maneuver")!, Stance: warriorAnomalies.get("Stance")!,
      State: warriorAnomalies.get("State")!, Perk: warriorAnomalies.get("Perk")!,
    },
    limitations: [
      "Automatic means a reviewed rank is available in the supported duel scenario. A partial rank has an explicit limit, depends on hand-entered data, or has only structural evidence for its authored effects.",
      "Catalog counts include every rank in each of the four ability collections. Warrior catalog counts include ranks with at least one resolved forward assignment to a tagged warrior.",
      "Assignment counts count each resolved warrior card and rank once. Broken references, reverse-only links and inferred ownership are excluded.",
      "This audit does not verify individual loadouts, declarations, requirements, higher-rank overrides, mode selection, opponents, effect activation or replay outcomes.",
      "This duel model does not resolve group combat, position, movement or rest. Review the coverage notes for an individual frozen duel before interpreting its results.",
    ],
  };
}
