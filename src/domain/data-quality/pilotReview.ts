import { canonicalJson, dataChangeSetSchema, reviewSnapshot, type ContentCollection, type DataChangeRow, type DataChangeSet } from "./dataChangeSet";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";

type CollectionRows = Map<string, Record<string, unknown>[]>;
type CatalogEntry = Record<string, unknown>;
type Family = readonly [ContentCollection, string, readonly number[]];
type Candidate = {
  proposed: DataChangeRow["proposed"];
  summary: string;
  unknowns: string[];
};

const common: Family[] = [
  ["Maneuver", "Koci Instynkt", [1, 2, 3]],
  ["Stance", "Postawa Defensywna", [1, 2, 3, 4, 5, 6]],
  ["State", "Ostrość Umysłu", [1]],
];
const pilot: Family[] = [...common, ["Maneuver", "Stadne Wycie", [1, 2, 3]]];
const warriors: Family[] = [
  ...common, ["State", "Defensywny Rytm", [1, 2, 3]],
  ["Maneuver", "Pełniejsza Zasłona", [1]], ["Maneuver", "Instynktowny Unik", [1]],
  ["Maneuver", "Lewy Sierpowy", [1]], ["Maneuver", "Prawy Sierpowy", [1]],
  ["Maneuver", "Jager", [1, 2, 3]],
];

function supported(effects: NonNullable<DataChangeRow["proposed"]["effects"]>, summary: string): Candidate
{
  return { proposed: { effects, simulatable: true, unsupportedReason: null }, summary, unknowns: [] };
}

function checkSource(record: CatalogEntry, wording: string, effects: unknown): void
{
  if (record.description !== wording || canonicalJson(record.effects ?? null) !== canonicalJson(effects)
    || (record.simulatable ?? null) !== (effects === null ? null : true) || record.unsupportedReason != null)
    throw new Error("Pilot source mapping changed; review the proposal.");
}

function modeCandidate(record: CatalogEntry, grade: number): Candidate
{
  if (record.effects != null || record.simulatable != null) throw new Error("Pilot source mode is already assessed; review it separately.");
  const passive = { type: "stat", mode: "self", duration: 0 };
  switch (record.name)
  {
    case "Postawa Defensywna":
    {
      const resistance = [1, 2, 4, 6, 8, 11][grade - 1]!;
      checkSource(record, `Zwiększa odporność o ${resistance}, zmniejsza obrażenia o ${grade}.`, null);
      return supported([{ ...passive, resistance, physicalDamage: -grade }],
        "Round-start stance. Apply resistance before either turn and subtract the stated amount once per physical hit.");
    }
    case "Defensywny Rytm":
      checkSource(record, `Testy fechtunku -${grade}, parowanie +${grade}`, null);
      if (!Array.isArray(record.structuredRequirements) || !record.structuredRequirements.some(
        item => item?.kind === "rankless" && item.text === "brak tarczy"))
        throw new Error("Shield requirement changed; review the proposal.");
      return supported([{ ...passive, requiresNoShield: true, parry: grade, fencingTest: -grade }],
        "Apply parry and fencing test modifiers only when fighting without a shield. Other prerequisites are for learning.");
    case "Ostrość Umysłu":
      checkSource(record, "Dodaje +2 do obrażeń.", null);
      return supported([{ ...passive, physicalDamage: 2 }],
        "Independent round-start state. Add two once per physical hit, including its maneuver, excluding spells.");
    default: throw new Error("Unknown pilot mode.");
  }
}

function oldDamage(grade: number)
{
  return { type: "damage", damage: { amount: grade ? 1 : 0, grade, bonus: grade ? 0 : 2 }, damageType: "zwyczajne" };
}

function maneuverCandidate(record: CatalogEntry, grade: number, checkTiming: boolean): Candidate
{
  const instant = record.name === "Koci Instynkt" || record.name === "Instynktowny Unik";
  if (checkTiming && (record.castTime !== (instant ? "Natychmiastowa" : "Standardowa")
    || record.cooldown !== (record.name === "Jager" ? 6 - grade : 0)))
    throw new Error("Maneuver timing changed; review the proposal.");
  const untilRoundEnd = { type: "stat", mode: "self", duration: 1, roundEnd: true };
  switch (record.name)
  {
    case "Koci Instynkt":
      checkSource(record, `Dodaje 1 niewrażliwości${grade === 1 ? "" : " i"} ${grade} odporności.`,
        [{ type: "stat", mode: "self", duration: 1, immunity: 1 }]);
      return supported([{ ...untilRoundEnd, refreshGroup: "koci-instynkt", immunity: 1, resistance: grade }],
        "From the triggering attack until round end. Refresh without stacking.");
    case "Pełniejsza Zasłona":
      checkSource(record, "Dodaje 1k2 parowania.", [oldDamage(1)]);
      return supported([{ ...untilRoundEnd, parryDieGrade: 1 }], "Roll once when declared. Add to parry until round end.");
    case "Instynktowny Unik":
      checkSource(record, "Dodaje 1k6 do uników.", [oldDamage(3)]);
      return supported([{ ...untilRoundEnd, dodgeDieGrade: 3 }], "Roll once in reaction. Add to dodge until round end.");
    case "Lewy Sierpowy":
    case "Prawy Sierpowy":
    {
      const left = record.name === "Lewy Sierpowy";
      checkSource(record, left ? "Dodaje 1k2 obrażeń, odejmuje 1 parowania." : "Dodaje 2 obrażenia, odejmuje 2 parowania.",
        [oldDamage(left ? 1 : 0)]);
      const bonus: Record<string, number> = left ? { grade: 1 } : { bonus: 2 };
      return supported([{ ...untilRoundEnd, parry: left ? -1 : -2 }, { type: "roll", modifier: "meleeDamage", ...bonus }],
        "Penalize parry on declaration until round end, even without a hit. Add damage to one melee blow.");
    }
    case "Jager":
    {
      const example = grade === 1
        ? "Pozwala dodać wybraną widmową kość obrażeń, ale odejmuje (ragnę tej kości)-2 precyzji, to znaczy że na przykład dodając kość 1k10 do strzału podlegasz karze 5-2=3 precyzji."
        : `Pozwala dodać wybraną kość obrażeń ale odejmuje maksymalną wartość kości dzieloną na dwa precyzji, to znaczy że na przykład dodając kość 1k10 do strzału podlegasz karze 5 precyzji (Max Kość 1k${grade * 10}).`;
      checkSource(record, example, grade === 1 ? [oldDamage(5)] : [oldDamage(5), oldDamage(grade * 5)]);
      return {
        proposed: { effects: [], simulatable: false, unsupportedReason: "Wybór kości i powiązana kara do Precyzji nie są obsługiwane." },
        summary: "One chosen die belongs to one successful shot. Penalize only its hit test. Examples and limits never add independent hits.",
        unknowns: ["Review withdrawal until die range, phantom status and weapon eligibility can be implemented for a selected shot."],
      };
    }
    case "Stadne Wycie":
      checkSource(record, `Dodaje 1 odporności${grade === 1 ? "" : ` i ${grade - 1} redukcji`} każdemu ze stada. Tylko jedno na rundę.`,
        [{ type: "stat", mode: "self", duration: 1, resistance: 1 }]);
      return {
        proposed: { effects: [], simulatable: false, unsupportedReason: "Silnik nie odwzorowuje pełnego działania na stado. Czas działania i wspólny limit użyć wymagają rozstrzygnięcia." },
        summary: "Candidate withdraws the incomplete self-only approximation.",
        unknowns: ["Approve withdrawal of the incomplete mapping.", "Define group targets, duration, who shares the once-per-round limit and its relation to cooldown 5."],
      };
    default: throw new Error("Unknown pilot maneuver.");
  }
}

/** Generate an effects-only review. Both human decisions always remain pending. */
export function preparePilotReview(
  collections: CollectionRows, source: DataChangeSet["source"], selection: "pilot" | "warriors" = "pilot",
): DataChangeSet
{
  const rows: DataChangeRow[] = [];
  for (const [collection, name, expected] of selection === "warriors" ? warriors : pilot)
  {
    const family = (collections.get(collection) ?? []).filter(record => record.name === name);
    const grades = family.map(record => record.grade).sort((a, b) => Number(a) - Number(b));
    if (canonicalJson(grades) !== canonicalJson(expected)) throw new Error("Pilot family inventory changed; review all ranks together.");
    for (const record of family)
    {
      const grade = Number(record.grade);
      const proposal = collection === "Maneuver"
        ? maneuverCandidate(record, grade, selection === "warriors")
        : modeCandidate(record, grade);
      const snapshot = reviewSnapshot(record);
      effectsAuthoringSchema.parse(proposal.proposed.effects);
      rows.push({
        reviewId: `${collection}-${record.id}`,
        collection, id: String(record.id), identityAssertions: { name, grade },
        expectedHash: snapshot.hash, before: snapshot.content, context: snapshot.context,
        proposed: proposal.proposed,
        changeKind: "mapping", reviewState: proposal.unknowns.length > 0 ? "needs-decision" : "unassessed",
        issues: [{ code: proposal.proposed.simulatable ? "DQ-SEMANTICS" : "DQ-SUPPORT", path: "effects", severity: "blocker", evidence: proposal.summary, resolution: null }],
        mechanics: { summary: proposal.summary, unknowns: proposal.unknowns },
        review: { content: { reviewer: "", decision: "pending", evidence: "" }, application: { reviewer: "", decision: "pending", evidence: "" }, acceptedRule: "" },
        verification: { schemaRevision: source.sourceRevision, engineRevision: source.sourceRevision, checks: [
          { name: "strict authoring parser", kind: "schema", result: "PASS", evidence: "Generated candidate parsed with effectsAuthoringSchema." },
          { name: "per-rank lifecycle and semantic fixture", kind: "engine", result: "NOT_RUN", evidence: "" },
        ] },
      });
    }
  }
  rows.sort((a, b) => a.collection.localeCompare(b.collection) || a.identityAssertions.name.localeCompare(b.identityAssertions.name) || a.identityAssertions.grade - b.identityAssertions.grade);
  return dataChangeSetSchema.parse({ schemaVersion: 1, batchId: `${selection}-${source.exportCreatedAt}`, source, rows });
}
