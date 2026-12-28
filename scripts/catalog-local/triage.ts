import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import { flattenEffects } from "@/domain/combat-lab/effects/Effect";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { canonicalJson, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import { maneuverProjection, readCatalogManeuver } from "./maneuvers";
import { triageGroups, type TriageCategory, type TriageMapping } from "./triage-decisions";

type Result = { category: TriageCategory | "outside-review"; reason: string; patch: Record<string, unknown> };

const byHash = new Map(triageGroups.flatMap(group => group.hashes.map(hash => [hash, group] as const)));
const reviewedRanks = 672;
if (byHash.size !== reviewedRanks || triageGroups.reduce((count, group) => count + group.hashes.length, 0) !== reviewedRanks)
  throw new Error("The frozen triage must contain exactly one decision per reviewed rank.");

function outsideReview(): Result
{
  return {
    category: "outside-review",
    reason: "Opis, kontekst lub zapis efektów nie odpowiada randze z zamrożonego przeglądu.",
    patch: {},
  };
}

const clarifications = [
  {
    name: "Dzicza Szarża", grade: 1,
    before: "Dodaj kość obrażeń 1k12.",
    after: "Do ciosu wykonywanego w szarży dodaj jedną kość obrażeń 1k12.",
  },
  ...[1, 2].map(grade => ({
    name: "Uskok Drapieżnika", grade,
    before: `Udany test sporny Refleksu kontra Refleks/Fechtunek/Fortel powoduje dodanie ${grade + 1} niewrażliwości.`,
    after: `W reakcji wykonaj test sporny Refleksu. Przeciwnik przed rzutem wybiera Refleks, Fechtunek albo Fortel. Jeśli wygrasz, od tego ataku do końca bieżącej rundy dodaj ${grade + 1} do swojej niewrażliwości.`,
  })),
  ...[1, 2].map(grade => ({
    name: "Popielny Dech", grade,
    before: `Test Refleksu o ST = ${grade + 6}. Nieudany powoduje kare −${grade + 1} redukcji i −${grade + 1} obrażenia.`,
    after: `Cel wykonuje test Refleksu o ST = ${grade + 6}. Jeżeli jego wynik jest niższy od ST, do końca bieżącej rundy odejmij celowi ${grade + 1} od łącznej redukcji i ${grade + 1} od obrażeń każdego jego trafionego ataku fizycznego.`,
  })),
  {
    name: "Zmysły Bazyliszka", grade: 1,
    before: "Dodaj 4 uniki na 2 rundy.",
    after: "W reakcji dodaj 4 do puli uników. Premia działa od bieżącego ataku przez dwie rundy, licząc bieżącą jako pierwszą.",
  },
];

function authoredEffects(mapping: TriageMapping, grade: number): Effect[]
{
  if (mapping === "basiliskSenses")
    return [{
      type: "stat", mode: "self", dodge: 4, duration: 2,
      roundsIncludingCurrent: true,
    }];

  const penalty = -(grade + 1);
  return [{
    type: "save", who: "target", st: grade + 6,
    pool: { pool: [{ anyOf: [{ group: "attributes", key: "reflex" }] }] },
    onFail: [{
      type: "stat", mode: "target", reductionBonus: penalty, physicalDamage: penalty,
      duration: 1, roundEnd: true,
    }],
  }];
}

/** Offline qualification of the reviewed ranks. Snapshots with other mechanics stay untouched. */
export function triageManeuver(row: Record<string, unknown>): Result
{
  if (typeof row.grade !== "number" || typeof row.description !== "string" ||
    row.unsupportedReason != null || row.simulatable === false) return outsideReview();

  const clarification = clarifications.find(entry => entry.name === row.name && entry.grade === row.grade);
  // Look up an exact M6 wording in the frozen triage without writing its former text back.
  const editorial = typeof row.name === "string" ? m6EditorialWording("Maneuver", row.name, row.grade) : undefined;
  const previous = row.description === editorial?.revised ? editorial.m5 : row.description;
  const original = previous === clarification?.after ? clarification.before : previous;
  const source = reviewSnapshot({
    ...row, description: original, effects: null, simulatable: null, unsupportedReason: null,
  });
  const group = byHash.get(source.hash);
  if (!group) return outsideReview();

  const { category, reason, mapping } = group;
  const effects = mapping && authoredEffects(mapping, row.grade);
  const hasEffects = row.effects != null && (!Array.isArray(row.effects) || row.effects.length > 0);
  if ((hasEffects || row.simulatable != null) &&
    (!effects || !hasEffects || row.simulatable !== true || canonicalJson(row.effects) !== canonicalJson(effects)))
    return outsideReview();

  const patch: Record<string, unknown> = {};
  if (clarification && row.description !== clarification.after) patch.description = clarification.after;
  if (effects && !hasEffects)
  {
    const authored = effectsAuthoringSchema.parse(effects);
    if (flattenEffects(authored).some(effect => effect.type === "damage"))
      throw new Error("Triage cannot create a separate damage source.");
    patch.effects = authored;
    patch.simulatable = true;

    const proposal = readCatalogManeuver({ ...row, ...patch });
    const projected = maneuverProjection(proposal.definition);
    if (!proposal.valid || projected.unsupported || projected.marker ||
      canonicalJson(projected.effects) !== canonicalJson(authored))
      throw new Error("The current duel projection rejected or changed the triage mapping.");
  }
  return { category, reason, patch };
}
