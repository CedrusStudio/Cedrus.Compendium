import { expect, it } from "vitest";
import { DataChangeBlockedError, prepareDataChangeSet, reviewSnapshot } from "../dataChangeSet";
import { preparePerkReview } from "../perkReview";

const source = { sourceRevision: "b".repeat(40), exportCreatedAt: "2026-12-21T08:15:00.409Z" };

function records()
{
  const catalog: Record<string, unknown>[] = [];
  function add(name: string, grade: number, description: string)
  {
    catalog.push({
      id: String(catalog.length + 1).padStart(26, "0"), name, grade, description, tags: [], characterIds: ["private-card"],
    });
  }
  for (const rank of [3, 1, 2])
  {
    add("Skupienie na Broni", rank, `+${rank} dmg/kość broni.`);
    add("Cios za ciosem", rank, `Wyrzucając dublet na kościach broni walki wręcz dodatkowo otrzymujesz kość obrażeń ${["", "k4", "k6", "k8"][rank]}.`);
    add("Riposta", rank, `Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje ${rank}dmg na następną turę przeciw temu przeciwnikowi.`);
    add("Stalowy Opór", rank, `Po wygranym teście siłowym wymuszonym przez przeciwnika dodaje ${rank} redukcji na najbliższy atak względem tego przeciwnika.`);
    if (rank < 3) add("Specjalizacja w Manewrach", rank, `Zmniejsza czas odnowienia konkretnego manewru o 1 (minimum ${rank === 1 ? "1//4" : "1//3"}).`);
  }
  add("Większy Fechtunek", 1, "Bazowy Fechtunek +1.");
  return new Map([["Perk", catalog]]);
}

it("binds the fourteen W1 rewrites to the original perk records without approving any mechanics or changes", () =>
{
  const data = records();
  const original = JSON.stringify([...data]);
  const bundle = preparePerkReview(data, source);
  expect(JSON.stringify([...data])).toBe(original);
  expect(bundle.rows).toHaveLength(14);
  expect(JSON.stringify(bundle)).not.toContain("private-card");
  const focused = bundle.rows.filter(row => row.identityAssertions.name === "Skupienie na Broni");
  expect(focused.map(row => row.identityAssertions.grade)).toEqual([1, 2, 3]);
  for (const row of focused)
  {
    expect(row.proposed.description).toContain(`+${row.identityAssertions.grade} za każdą rzuconą kość broni`);
    expect(row.proposed.description).toContain("obie bronie");
    expect(row.proposed.description).toContain("kości widmowe");
    expect(row.proposed.description).toContain("nie obejmuje dodatkowych kości obrażeń ani zaklęć");
    expect(row.mechanics.unknowns).toEqual([]);
  }
  for (const row of bundle.rows)
  {
    expect(row.collection).toBe("Perk");
    expect(row.changeKind).toBe("editorial");
    expect(Object.keys(row.proposed)).toEqual(["description"]);
    expect(row.expectedHash).toBe(reviewSnapshot(data.get("Perk")!.find(record => record.id === row.id)!).hash);
    expect(row.review.content.decision).toBe("pending");
    expect(row.review.application.decision).toBe("pending");
  }
  expect(bundle.rows.find(row => row.identityAssertions.name === "Riposta")!.mechanics.unknowns.length).toBeGreaterThan(0);
  expect(() => prepareDataChangeSet(bundle)).toThrow(DataChangeBlockedError);
  data.get("Perk")!.reverse();
  expect(preparePerkReview(data, source)).toEqual(bundle);
});

it.each(["duplicate", "missing", "extra", "text", "effects"])("rejects %s source drift before creating a draft", change =>
{
  const data = records();
  const rows = data.get("Perk")!;
  if (change === "duplicate") rows[0]!.grade = 1;
  if (change === "missing") rows.shift();
  if (change === "extra") rows.push({ ...rows[0], grade: 4 });
  if (change === "text") rows[0]!.description = "+1 dmg/kość broni.";
  if (change === "effects") rows[0]!.effects = [];
  expect(() => preparePerkReview(data, source)).toThrow(/Perk/);
});
