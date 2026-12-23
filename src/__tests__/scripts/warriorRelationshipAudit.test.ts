import { describe, expect, it } from "vitest";
import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { buildRelationshipAudit } from "../../../scripts/warrior-review/relationship-audit";
import type { HistoricalRank } from "../../../scripts/warrior-review/relationship-history";
import { relationshipPreviewDocument, relationshipPreviewMatches } from "../../../scripts/warrior-review/relationship-preview";
import type { CharacterLinks, Entry, Source } from "../../../scripts/warrior-review/source";

const historicalRevision = "a".repeat(40);

function card(id: string, perksIds: string[], tags = ["  WoJak "]): CharacterLinks
{
  return { id, tags, perksIds, maneuversIds: [], stancesIds: [], statesIds: [] };
}

function perk(id: string, name: string, grade: number, characterIds: string[] = []): Entry
{
  return {
    id, kind: "Perk", name, grade, characterIds, description: "Current text", price: 1,
    tags: [], replaces: [], structuredRequirements: [], invalidRequirements: false, effects: [],
  };
}

function old(id: string, name: string, grade: number, extra: Partial<HistoricalRank> = {}): HistoricalRank
{
  return {
    id, kind: "Perk", name, grade, description: "", revision: historicalRevision,
    path: "formatted-data/perks.json", ...extra,
  };
}

function fixture(characters: CharacterLinks[], entries: Entry[])
{
  const source: Source = { characters, entries, createdAt: "2026-01-02T03:04:05.000Z", manifestSha256: "manifest", hashes: {} };
  const fullRecord = (record: { id: string }) => contentHash({ ...record, internalNote: "private-fixture-value" });
  const hashes = new Map([
    ["Character", new Map(characters.map(row => [row.id, fullRecord(row)]))],
    ["Perk", new Map(entries.map(row => [row.id, fullRecord(row)]))],
  ]);
  return { source, hashes };
}

describe("offline warrior relationship diagnosis", () => {
  it("uses immutable kind and ID evidence before comparing name, spacing, case and grade", () => {
    const warrior = card("warrior-one", [
      "same", "old-same", "other", "old-other", "old-unassigned", "old-accent", "old-punctuation",
      "old-duplicate-catalog", "old-conflicting-history", "wrong-kind", "unknown",
    ]);
    const { source, hashes } = fixture([warrior], [
      perk("same", "ŁĄCZONY CIOS", 2, ["warrior-one"]),
      perk("other", "Unik", 1, ["warrior-one"]),
      perk("unassigned", "Skok", 1),
      perk("no-accent", "Plynny", 1),
      perk("no-punctuation", "Płynny-Cios", 1),
      perk("duplicate-a", "Uderzenie", 1),
      perk("duplicate-b", "  uderzenie ", 1),
    ]);
    const { summary, details, preview } = buildRelationshipAudit(source, [
      old("old-same", "  Łączony\t cios  ", 2),
      old("old-same", "ŁĄCZONY CIOS", 2, { revision: "b".repeat(40) }),
      old("old-other", "Unik", 2),
      old("old-unassigned", "Skok", 1),
      old("old-accent", "Płynny", 1),
      old("old-punctuation", "Płynny Cios", 1),
      old("old-duplicate-catalog", "Uderzenie", 1),
      old("old-conflicting-history", "Unik", 1),
      old("old-conflicting-history", "Unik", 2, { revision: "b".repeat(40) }),
      old("wrong-kind", "Unik", 1, { kind: "Stance" }),
    ], hashes);

    const perks = details.find(row => row.kind === "Perk")!;
    expect(Object.fromEntries(perks.broken.map(({ rankId, status }) => [rankId, status]))).toEqual({
      "old-same": "already-assigned-same-rank",
      "old-other": "already-assigned-different-rank",
      "old-unassigned": "same-rank-not-assigned",
      "old-accent": "no-matching-current-rank",
      "old-punctuation": "no-matching-current-rank",
      "old-duplicate-catalog": "ambiguous",
      "old-conflicting-history": "ambiguous",
      "wrong-kind": "unverified",
      unknown: "unverified",
    });
    expect(perks.broken.find(row => row.rankId === "old-same")).toMatchObject({
      historical: [
        { revision: historicalRevision, grade: 2, hasDescription: false },
        { revision: "b".repeat(40), grade: 2, hasDescription: false },
      ],
      sameRank: [{ id: "same", grade: 2, assigned: true }],
      exclusions: [],
    });
    expect(perks.broken.find(row => row.rankId === "old-other")).toMatchObject({
      assignedDifferentRank: [{ id: "other", grade: 1 }],
      exclusions: ["requires-owner-rank-decision"],
    });
    expect(preview).toEqual([{
      collection: "Character", id: warrior.id, field: "perksIds",
      beforeHash: hashes.get("Character")!.get(warrior.id), before: warrior.perksIds,
      after: warrior.perksIds.filter(id => id !== "old-same"),
      changes: [{
        action: "remove-stale-forward", id: "old-same",
        evidence: { collection: "Perk", id: "same", beforeHash: hashes.get("Perk")!.get("same") },
        preconditions: {
          obsoleteRankAbsent: { collection: "Perk", id: "old-same" },
          uniqueCurrentRank: { collection: "Perk", id: "same", normalizedName: "łączony cios", grade: 2 },
        },
      }],
    }]);
    expect(summary.find(row => row.kind === "Perk")?.warriors).toMatchObject({
      broken: 9, exactHistoricalLinks: 7, exactHistoricalIds: 7, staleForwardRemovalCandidates: 1,
    });
    expect(JSON.stringify(summary)).not.toContain(warrior.id);
    expect(JSON.stringify({ details, preview })).not.toContain("private-fixture-value");
  });

  it("separates reverse drift, exact duplicates and unsafe repairs while preserving field order", () => {
    const warrior = card("warrior-one", ["duplicate", "current", "old-conflict", "duplicate", "old-text", "old-repeated", "old-repeated", "other-rank"]);
    const bystander = card("bystander", ["current"], []);
    const { source, hashes } = fixture([warrior, bystander], [
      perk("duplicate", "Duplicate", 1),
      perk("current", "Same", 1, ["absent-card", "bystander"]),
      perk("other-rank", "Same", 2, [warrior.id]),
      perk("reverse-only", "Other", 1, [warrior.id, warrior.id, "absent-card", "absent-card"]),
    ]);
    const original = JSON.stringify(source);
    const { details, preview, summary } = buildRelationshipAudit(source, [
      old("old-conflict", "Same", 1),
      old("old-text", "Same", 1, { description: "Different historical mechanic" }),
      old("old-repeated", "Same", 1),
    ], hashes);
    const perks = details.find(row => row.kind === "Perk")!;
    expect(perks.broken).toEqual(expect.arrayContaining([
      expect.objectContaining({ rankId: "old-conflict", exclusions: ["other-rank-of-this-name-already-assigned"] }),
      expect.objectContaining({ rankId: "old-text", exclusions: ["other-rank-of-this-name-already-assigned", "historical-description-differs"] }),
      expect.objectContaining({ rankId: "old-repeated", exclusions: ["repeated-forward-reference", "other-rank-of-this-name-already-assigned"] }),
    ]));
    expect(perks.missingReverse).toEqual([
      { rankId: "duplicate", characterId: warrior.id, count: 2, warrior: true, exclusions: ["repeated-forward-reference"] },
      { rankId: "current", characterId: warrior.id, count: 1, warrior: true, exclusions: [] },
    ]);
    expect(perks.reverseOnly).toEqual(expect.arrayContaining([
      expect.objectContaining({ rankId: "reverse-only", characterId: warrior.id, orphan: false, exclusions: ["forward-assignment-absent"] }),
      expect.objectContaining({ rankId: "reverse-only", characterId: "absent-card", orphan: true, exclusions: ["character-absent-from-export"] }),
    ]));
    const stats = summary.find(row => row.kind === "Perk")!;
    expect(stats.all).toMatchObject({
      broken: 3, duplicateForwardOccurrences: 2, duplicateReverseOccurrences: 2,
      missingReverse: 2, missingReverseCandidates: 1, reverseOnly: 3, orphanReverse: 2,
      staleForwardRemovalCandidates: 0, forwardDeduplicationCandidates: 1,
    });
    expect(stats.warriors).toMatchObject({ reverseOnly: 1, orphanReverse: 0, duplicateReverseOccurrences: 1 });
    expect(preview).toEqual([
      expect.objectContaining({
        collection: "Character", id: warrior.id, field: "perksIds",
        after: ["duplicate", "current", "old-conflict", "old-text", "old-repeated", "old-repeated", "other-rank"],
      }),
      expect.objectContaining({
        collection: "Perk", id: "current", field: "characterIds",
        before: ["absent-card", "bystander"], after: ["absent-card", "bystander", warrior.id],
        changes: [{
          action: "add-reverse", id: warrior.id,
          evidence: { collection: "Character", id: warrior.id, beforeHash: hashes.get("Character")!.get(warrior.id) },
        }],
      }),
    ]);
    expect(JSON.stringify(source)).toBe(original);
    expect(() => buildRelationshipAudit(source, [], new Map())).toThrow(/verified record hash/);
  });

  it("invalidates the preview if the old ID reappears, another matching rank is added, or export bytes change", () => {
    const warrior = card("warrior-one", ["current", "obsolete"]);
    const current = perk("current", "Pewny Cios", 1, [warrior.id]);
    const history = [old("obsolete", "Pewny Cios", 1)];
    const originalHashes = { _manifest: "same-manifest", Perk: "before", Character: "character", Weapon: "weapon" };
    const prepare = (entries: Entry[], sourceSha256 = originalHashes) => {
      const { source, hashes } = fixture([warrior], entries);
      const audit = buildRelationshipAudit(source, history, hashes);
      return relationshipPreviewDocument(historicalRevision, sourceSha256, [], audit.preview);
    };

    const preview = prepare([current]);
    expect(preview.rows).toHaveLength(1);
    expect(relationshipPreviewMatches(JSON.parse(JSON.stringify(preview)), preview)).toBe(true);
    // Each new rank invalidates the plan despite unchanged hashes for both the target card and its chosen counterpart.
    const reappeared = prepare([current, perk("obsolete", "Different Catalog Row", 1, [warrior.id])]);
    const ambiguous = prepare([current, perk("new", "  pewny   cios ", 1)]);
    expect(reappeared.rows).toHaveLength(0);
    expect(ambiguous.rows).toHaveLength(0);
    expect(relationshipPreviewMatches(preview, reappeared)).toBe(false);
    expect(relationshipPreviewMatches(preview, ambiguous)).toBe(false);
    const unrelatedChange = prepare([current], { ...originalHashes, Weapon: "changed-weapon" });
    expect(unrelatedChange.rows).toEqual(preview.rows);
    expect(relationshipPreviewMatches(preview, unrelatedChange)).toBe(false);
    expect(relationshipPreviewMatches({ ...preview, rows: [] }, preview)).toBe(false);
  });

});
