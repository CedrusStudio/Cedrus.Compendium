import { expect, it } from "vitest";
import { checkMembershipChange } from "../../../scripts/catalog-local/drafts";
import { planLinks, type RankEvidence } from "../../../scripts/catalog-local/links";
import type { CharacterLinks, Entry, Source } from "../../../scripts/warrior-review/source";

function card(id: string, additions: Partial<CharacterLinks> = {}): CharacterLinks
{
  return { id, tags: [], maneuversIds: [], stancesIds: [], statesIds: [], perksIds: [], ...additions };
}

function rank(id: string, additions: Partial<Entry> = {}): Entry
{
  return { id, kind: "Perk", name: "Ability", grade: 1, description: "Current definition", tags: [], price: 4,
    structuredRequirements: [], invalidRequirements: false, replaces: [], effects: null, characterIds: [], ...additions };
}

function source(characters: CharacterLinks[], entries: Entry[]): Source
{
  return { characters, entries, manifestSha256: "manifest", hashes: {}, createdAt: "2026-12-23T00:00:00.000Z" };
}

function historic(id: string, additions: Partial<RankEvidence> = {}): RankEvidence
{
  return { id, kind: "Perk", name: "Ability", grade: 1, description: "Historical definition", source: "fixture", ...additions };
}

it("keeps valid card links in order, quarantines every missing occurrence and repairs the projected inverse", () => {
  const live = rank("live", { characterIds: ["orphan", "one", "one", "reverse-only", "reverse-only"] });
  const second = rank("second", { name: "Second" });
  const original = source([
    card("one", { perksIds: ["missing", "second", "live", "live"], maneuversIds: ["other-missing"] }),
    card("two", { perksIds: ["live"] }), card("reverse-only"),
  ], [live, second]);
  const history = [historic("missing")];
  const { changes, report } = planLinks(original, history);
  expect(changes).toContainEqual({ model: "Character", id: "one", patch: { perksIds: ["missing", "second", "live"] } });
  expect(changes).toContainEqual({ model: "Perk", id: "live", patch: { characterIds: ["one", "reverse-only", "reverse-only", "two"] } });
  for (const { model, id, field, before, after } of report.fields)
    expect(() => checkMembershipChange({ model, id, before: { [field]: before }, after: { [field]: after } })).not.toThrow();
  expect(report.fields).toContainEqual({ model: "Character", id: "one", field: "perksIds",
    before: ["missing", "second", "live", "live"], after: ["missing", "second", "live"] });
  const perks = report.catalogs.find(catalog => catalog.kind === "Perk");
  expect(perks?.quarantined).toMatchObject([{ rankId: "missing", count: 1, status: "dead-duplicate", action: "preserved", descriptionMatches: false }]);
  expect(perks?.removedOrphanReverse).toMatchObject([{ characterId: "orphan" }]);
  expect(perks?.unresolvedReverse).toMatchObject([{ characterId: "reverse-only" }]);
  expect(perks?.deduplicatedReverse).toMatchObject([{ characterId: "one", count: 2 }]);
  const applied = {
    ...original,
    characters: original.characters.map(row => ({ ...row,
      ...changes.find(change => change.model === "Character" && change.id === row.id)?.patch })),
    entries: original.entries.map(row => ({ ...row,
      ...changes.find(change => change.model === row.kind && change.id === row.id)?.patch })),
  };
  const secondPass = planLinks(applied, history);
  expect(secondPass.changes).toEqual([]);
  expect(secondPass.report.catalogs.find(catalog => catalog.kind === "Perk")?.unresolvedReverse).toMatchObject([{ characterId: "reverse-only" }]);
});

it("keeps repeated missing IDs but stops a write that would leave a duplicate in an edited direct list", () => {
  const perksIds = ["held", "live", "held", "live"];
  const { changes } = planLinks(source([card("one", { perksIds })], [rank("live")]), []);
  const edit = changes.find(row => row.model === "Character")!;
  expect(edit.patch.perksIds).toEqual(["held", "live", "held"]);
  expect(() => checkMembershipChange({ ...edit, before: { perksIds }, after: edit.patch })).toThrow("repeated ID");
});

it("adds the current Czyrakownik I only to the specifically authorized Mumia card", () => {
  const mummy = "01KA25N7BDG3WXMBG81NG9P2Y5";
  const obsolete = "01KA1ZB73P7FHFWJKMGFTJJG5W";
  const current = "01KS8AF69YPW460VSQR52367T7";
  const history = [historic(obsolete, { name: "Czyrakownik", description: "" })];
  const base = source([
    card(mummy, { perksIds: ["held-first", obsolete, "held-second"] }), card("another-card", { perksIds: [obsolete] }),
  ], [rank(current, { name: "Czyrakownik" })]);
  const result = planLinks(base, history);
  expect(result.changes).toEqual([
    { model: "Character", id: mummy, patch: { perksIds: ["held-first", current, "held-second"] } },
    { model: "Perk", id: current, patch: { characterIds: [mummy] } },
  ]);
  expect(result.report.catalogs.find(catalog => catalog.kind === "Perk")?.quarantined).toEqual(expect.arrayContaining([
    expect.objectContaining({ characterId: mummy, rankId: obsolete, approvedId: current, action: "replaced" }),
    expect.objectContaining({ characterId: "another-card", rankId: obsolete, status: "unconfirmed-replacement", action: "preserved" }),
  ]));
  const withoutProof = planLinks(base, [historic(obsolete, { name: "Czyrakownik", grade: 2 })]);
  expect(withoutProof.changes).toEqual([]);
});

it("keeps a current grade and preserves competing historical findings for review", () => {
  const original = source([
    card("fighter", { perksIds: ["dead", "grade-two", "ambiguous"] }),
  ], [rank("grade-two", { grade: 2 }), rank("grade-three", { grade: 3 })]);
  const { report, changes } = planLinks(original, [
    historic("dead", { grade: 3 }), historic("ambiguous", { name: "Other" }), historic("ambiguous", { name: "Conflicting" }),
  ]);
  expect(changes).toContainEqual({ model: "Perk", id: "grade-two", patch: { characterIds: ["fighter"] } });
  expect(changes.some(change => change.model === "Character")).toBe(false);
  expect(report.catalogs.find(catalog => catalog.kind === "Perk")?.quarantined).toMatchObject([
    { rankId: "dead", status: "different-rank-on-card", differentAssigned: [{ grade: 2 }] },
    { rankId: "ambiguous", status: "conflicting-history" },
  ]);
});

it("does not generalize the Pięściarz decision to another assignment with matching names and ranks", () => {
  const fighter = "fighter";
  const obsolete = "obsolete";
  const kept = "kept";
  const history = [historic(obsolete, { name: "Potężne  Uderzenie", grade: 3 })];
  const rankTwo = rank(kept, { name: "Potężne Uderzenie", grade: 2, characterIds: [fighter] });
  const original = source([
    card(fighter, { perksIds: ["held", obsolete, kept] }), card("another-card", { perksIds: [obsolete, kept] }),
  ], [rankTwo]);
  const result = planLinks(original, history);
  expect(result.changes.filter(change => change.model === "Character")).toEqual([]);
  expect(result.report.catalogs.find(catalog => catalog.kind === "Perk")?.quarantined)
    .toContainEqual(expect.objectContaining({ characterId: fighter, rankId: obsolete, action: "preserved" }));
  const withoutKept = source([card(fighter, { perksIds: [obsolete] })], [rankTwo]);
  expect(planLinks(withoutKept, history).changes).toEqual([]);
});
