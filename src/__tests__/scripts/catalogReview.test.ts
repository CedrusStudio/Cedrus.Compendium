import { describe, expect, it } from "vitest";
import { reviewSnapshot, type DataChangeSet } from "@/domain/data-quality/dataChangeSet";
import { profileRanks } from "@/domain/combat-lab/engine/profileRanks";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { graphHash, linkModels } from "../../../scripts/catalog-local/membership";
import { project } from "../../../scripts/catalog-local/rehearse";
import {
  applyJournal, buildCandidate, coalesceContent, draftBatches, reviewDescriptions, verifyEarlierPlan,
  type CatalogData,
} from "../../../scripts/catalog-review/guardedPlan";
import { reviewM6Wording } from "../../../scripts/catalog-review/reviewM6Wording";
import { triageRemaining } from "../../../scripts/catalog-review/triage";

const first = "01K9Z6YGZ7MY8R4WC53999TK97";
const second = "01K9Z6YGZ7K2PPEYBV5SNGVC2C";
const third = "01K9Z6YGZ7AX8M1RK36AEA72RW";
const revision = "a".repeat(40);
const source = { exportCreatedAt: "2026-12-23T12:00:00.000Z", sourceRevision: revision };

function fixture()
{
  const review = profileRanks.find(item => item.rule === "aimedShot" && item.grade === 1)!;
  const rank = {
    id: first, name: review.name, grade: review.grade, description: review.original, price: 4,
    castTime: review.castTime, cooldown: review.cooldown, tags: [...review.tags!],
    structuredRequirements: [...review.structuredRequirements!], replaces: [], characterIds: [],
    effects: null, simulatable: null, unsupportedReason: null,
  };
  const makeCatalog = (): CatalogData => new Map(linkModels.map(model => [model, model === "Maneuver" ? [rank] : []]));
  return { review, rank, makeCatalog };
}

describe("catalog review candidates", () =>
{
  it("coalesces an overlapping description and preserves old sibling fields", () =>
  {
    const { rank, review, makeCatalog } = fixture();
    const previous = draftBatches(makeCatalog(), [{
      model: "Maneuver", id: rank.id, patch: { description: review.editorial },
    }], source, revision, "prior");
    const rows = [...previous[0]!.batch.rows];
    rows[0]!.proposed = { ...rows[0]!.proposed, unsupportedReason: "Retained decision" };
    const newText = {
      id: rank.id, name: rank.name, grade: rank.grade, marker: review.rule,
      originalDescription: rank.description, qualifiedDescription: review.editorial!, proposedDescription: review.proposal,
      originalHash: "before", qualifiedHash: "earlier", proposedHash: "after",
    };
    expect(coalesceContent(rows, [newText])).toEqual([{
      model: "Maneuver", id: rank.id, patch: { description: review.proposal, unsupportedReason: "Retained decision" },
    }]);
    expect(() => coalesceContent(rows, [{ ...newText, qualifiedDescription: "Changed input" }])).toThrow("qualified text");
    expect(() => coalesceContent(rows, [newText, newText])).toThrow("Duplicate reviewed description");
  });

  it("rehearses the exact earlier plan, emits guarded full and delta proposals, and restores both input snapshots", () =>
  {
    loadPlugins();
    const { rank, review, makeCatalog } = fixture();
    const original = makeCatalog();
    const qualified = structuredClone(original);
    const before = graphHash(original);
    const membership = project(qualified, [{ model: "Maneuver", id: rank.id, patch: { characterIds: [second] } }]);
    const after = graphHash(qualified);
    const links = { before, after, changes: 1 };

    const oldChange = { model: "Maneuver", id: rank.id, patch: { description: review.editorial } };
    const priorBatches = draftBatches(qualified, [oldChange], source, revision, "prior");
    const previousContent = project(qualified, [oldChange]);
    const oldJournal = [...previousContent, ...membership];
    expect(verifyEarlierPlan(original, qualified, oldJournal, priorBatches, links, source).membership).toEqual(membership);

    const reviews = reviewDescriptions(original, qualified, [review]);
    const next = buildCandidate(original, qualified, reviews, priorBatches, membership, links, source, revision, revision);
    const row = next.pending[0]!.batch.rows[0]!;
    const delta = next.deltaPending[0]!.batch.rows[0]!;
    expect(row.before.description).toBe(rank.description);
    expect(row.expectedHash).toBe(reviewSnapshot(rank).hash);
    expect(delta.before.description).toBe(review.editorial);
    expect(delta.proposed).toEqual({ description: review.proposal });
    expect(row.review.application.decision).toBe("pending");
    expect(row.review.content.decision).toBe("pending");
    expect(next.journal).toHaveLength(2);
    expect(next.full.get("Maneuver")?.[0]).toEqual({ ...rank, characterIds: [second], description: review.proposal });
    expect(original.get("Maneuver")?.[0]).toEqual(rank);
    expect(qualified.get("Maneuver")?.[0]).toEqual({ ...rank, description: review.editorial, characterIds: [second] });

    const modified: DataChangeSet = structuredClone(priorBatches[0]!.batch);
    modified.rows[0]!.expectedHash = "0".repeat(64);
    expect(() => verifyEarlierPlan(original, qualified, oldJournal,
      [{ ...priorBatches[0]!, batch: modified }], links, source)).toThrow("base drift");
  });

  it("binds M6 wording to the exact reviewed cohort and keeps manual mechanics disabled", () => {
    const original = fixture().makeCatalog();
    const held = { id: third, name: "Jager", grade: 1, description: "Manual", effects: [], simulatable: false };
    original.get("Maneuver")!.push(held);
    const qualified = structuredClone(original);
    expect(() => reviewM6Wording(original, qualified)).toThrow("inventory");
    original.get("Maneuver")!.push({ ...held, id: second });
    expect(() => reviewM6Wording(original, qualified)).toThrow("ambiguous");
    qualified.get("Maneuver")![1]!.simulatable = true;
    expect(() => reviewM6Wording(original, qualified)).toThrow("manual clarification");
  });

  it("checks a revised perk in both journals and rejects an unexpected prior text", () => {
    const original = fixture().makeCatalog();
    const perk = { id: third, name: "Czyrakownik", grade: 1, description: "Source", characterIds: [] };
    original.set("Perk", [perk]);
    const qualified = structuredClone(original);
    const links = { before: graphHash(original), after: graphHash(qualified) };
    const changes = [{ model: "Perk", id: third, patch: { description: "Earlier" } }];
    const prior = draftBatches(original, changes, source, revision, "prior");
    project(qualified, changes);
    const start = reviewSnapshot(perk);
    const old = reviewSnapshot(qualified.get("Perk")![0]!);
    const proposed = { description: "Revised" };
    const row = {
      model: "Perk" as const, id: third, name: perk.name, grade: perk.grade, proposed,
      original: start.content, qualified: old.content, originalHash: start.hash, qualifiedHash: old.hash,
      proposedHash: reviewSnapshot({ ...perk, ...proposed }).hash,
    };
    const run = () => buildCandidate(original, qualified, [], prior, [], links, source, revision, revision, [], [], [row]);
    const result = run();
    expect(result.full.get("Perk")![0]).toMatchObject(proposed);
    expect(result.journal[0].before.description).toBe("Source");
    expect(result.deltaJournal[0].before.description).toBe("Earlier");
    expect(result.pending[0].batch.rows[0].changeKind).toBe("editorial");
    row.qualified.description = "Other";
    expect(run).toThrow("verified rank patch");
  });

  it("fails closed for journal conflicts and unexpected rule text", () =>
  {
    loadPlugins();
    const { rank, review, makeCatalog } = fixture();
    const original = makeCatalog();
    const wrongRow = { model: "Maneuver", id: rank.id, before: { description: "Drift" }, after: { description: review.proposal } };
    expect(() => applyJournal(original, [wrongRow], "forward")).toThrow("before-values");
    expect(original.get("Maneuver")?.[0]).toEqual(rank);
    expect(() => reviewDescriptions(original, original, [{ ...review, proposal: "Altered unrecognized rule" }]))
      .toThrow("executable projection");
  });
});

describe("remaining warrior triage", () =>
{
  it("counts unique direct assignments and preserves unresolved entries and priorities", () =>
  {
    const decisions = [
      { id: first, name: "Nieuchwytność", grade: 1, category: "model-gap" },
      { id: second, name: "Instynktowny Atak", grade: 2, category: "model-gap" },
      { id: third, name: "Niski Kopniak", grade: 1, category: "model-gap" },
    ];
    const cards = [
      { tags: ["wojownik"], maneuversIds: [first, first, second] },
      { tags: [" ŁUCZNIK "], maneuversIds: [first, third] },
      { tags: ["mag"], maneuversIds: [second] },
    ];
    const result = triageRemaining(cards, decisions, new Set([third]), new Set([first]));
    expect(result.summary).toEqual({ ranks: 2, families: 2, assignments: 3, cards: 2, projected: 1, manual: 1, projectedAssignments: 2 });
    expect(result.ranks).toMatchObject([
      { id: first, assignments: 2, priority: true, disposition: "projected", nextDecision: null },
      { id: second, assignments: 1, priority: true, disposition: "manual-rule", nextDecision: expect.any(String) },
    ]);
    expect(() => triageRemaining(cards, [{ ...decisions[0]!, name: "Unknown" }], new Set(), new Set()))
      .toThrow("Missing triage");
  });
});
