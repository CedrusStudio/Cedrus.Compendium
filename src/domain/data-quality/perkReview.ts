import { dataChangeSetSchema, reviewSnapshot, type DataChangeRow, type DataChangeSet } from "./dataChangeSet";
import { reviewDescription } from "./warriorDescriptions";
import { auditPerkMechanics } from "./warriorPerkAudit";

// Limit an editorial batch to the five complete families with W1 rewrites.
// Frequency, assigned characters and tags never select an automatic effect.
const families: ReadonlyArray<readonly [string, number, (grade: number) => string]> = [
  ["Cios za ciosem", 3, rank => `Wyrzucając dublet na kościach broni walki wręcz dodatkowo otrzymujesz kość obrażeń k${2 + 2 * rank}.`],
  ["Riposta", 3, rank => `Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje ${rank}dmg na następną turę przeciw temu przeciwnikowi.`],
  ["Skupienie na Broni", 3, rank => `+${rank} dmg/kość broni.`],
  ["Specjalizacja w Manewrach", 2, rank => `Zmniejsza czas odnowienia konkretnego manewru o 1 (minimum 1//${5 - rank}).`],
  ["Stalowy Opór", 3, rank => `Po wygranym teście siłowym wymuszonym przez przeciwnika dodaje ${rank} redukcji na najbliższy atak względem tego przeciwnika.`],
];

export function preparePerkReview(
  collections: Map<string, Record<string, unknown>[]>, source: DataChangeSet["source"],
): DataChangeSet
{
  const catalog = collections.get("Perk") ?? [];
  const rows: DataChangeRow[] = [];
  for (const [name, count, original] of families)
  {
    const ranks = catalog.filter(record => record.name === name).sort((a, b) => Number(a.grade) - Number(b.grade));
    if (ranks.length !== count) throw new Error("Perk family inventory changed.");
    for (const [index, record] of ranks.entries())
    {
      const grade = index + 1;
      const snapshot = reviewSnapshot(record);
      const { description, effects, simulatable, unsupportedReason } = snapshot.content;
      if (record.grade !== grade || description !== original(grade)
        || effects !== null || simulatable !== null || unsupportedReason !== null)
        throw new Error("Perk source changed. Review all ranks together.");

      const review = reviewDescription({ kind: "Perk", name, grade, description });
      if (review.proposal === description || !review.changes.length) throw new Error("No matching editorial change.");
      const audit = auditPerkMechanics(name, grade);
      rows.push({
        reviewId: `Perk-${record.id}`, collection: "Perk", id: String(record.id), identityAssertions: { name, grade },
        expectedHash: snapshot.hash, before: snapshot.content, context: snapshot.context,
        proposed: { description: review.proposal }, changeKind: "editorial",
        reviewState: review.questions.length ? "needs-decision" : "unassessed",
        issues: review.changes.map(evidence => ({ code: "DQ-WORDING", path: "description", severity: "warning", evidence, resolution: null })),
        mechanics: { summary: audit.note, unknowns: review.questions },
        review: { content: { reviewer: "", decision: "pending", evidence: "" }, application: { reviewer: "", decision: "pending", evidence: "" }, acceptedRule: "" },
        verification: { schemaRevision: source.sourceRevision, engineRevision: source.sourceRevision, checks: [
          { name: "editorial proposal schema", kind: "schema", result: "PASS", evidence: "Validated by dataChangeSetSchema with a description-only patch." },
        ] },
      });
    }
  }
  return dataChangeSetSchema.parse({ schemaVersion: 1, batchId: `perks-${source.exportCreatedAt}`, source, rows });
}
