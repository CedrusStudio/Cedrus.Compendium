import { Prisma } from "@prisma/client";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { offenseSchema } from "@/persistence/schemas/characters/combat/offenseSchema";
import { balanceSensitivity } from "../../../scripts/warrior-data/audit";
import { buildWarriorDataProposal, dualistaId, projectWarriorData } from "../../../scripts/warrior-data/proposal";
import { rehearseWarriorData } from "../../../scripts/warrior-data/rehearse";

const weapon = { amount: 3, grade: 3, bonus: 2, isPhantom: false, critical: { power: 2, range: 1 } };
const offense = {
  id: "01KA25N7B8K3SC718VB0KJEAAF", name: "Podstawowa", description: null, leadingWeapon: weapon, secondaryWeapon: null,
  damageBonus: { amount: 1, grade: 4, bonus: 7, isPhantom: false }, additionalDamageBonus: null,
};
const dualista = {
  id: dualistaId, name: "Dualista", talents: [], tags: ["wojak"], weaponsIds: [], maneuversIds: [],
  offenses: [offense], apiKeys: ["fixture-sensitive-field"], unrelated: { keep: ["all", "values"] },
};
const other = { ...dualista, id: "other-warrior", name: "Other", offenses: [] };

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
  {
    if (relative(resolve(tmpdir()), dirname(resolve(root))) !== "" || !basename(root).startsWith("warrior-data-test-"))
      throw new Error("Unexpected test output location.");
    rmSync(root, { recursive: true, force: true });
  }
});

describe("offline warrior data rehearsal", () => {
  it("splits exactly one recorded weapon pool and reverses the complete collection", () => {
    const source = structuredClone([dualista, other]);
    const { patch, inverse } = buildWarriorDataProposal(source);
    const projected = projectWarriorData(source, patch);
    const expected = {
      ...offense,
      leadingWeapon: { ...weapon, amount: 2 },
      secondaryWeapon: { ...weapon, amount: 1 },
    };
    expect(projected).toEqual([{ ...dualista, offenses: [expected] }, other]);
    expect(projectWarriorData(projected, inverse)).toEqual(source);
    expect(source).toEqual([dualista, other]);
    expect(offenseSchema.parse({ ...expected, description: undefined, additionalDamageBonus: undefined }))
      .toMatchObject({ leadingWeapon: expected.leadingWeapon, secondaryWeapon: expected.secondaryWeapon });
  });

  it("rejects stale input and unauthorized fields or values in either direction", () => {
    const { patch, inverse } = buildWarriorDataProposal([dualista, other]);
    const projected = projectWarriorData([dualista, other], patch);
    expect(() => projectWarriorData([dualista, { ...other, unrelated: null }], patch)).toThrow("Character source differs");
    expect(() => projectWarriorData([dualista, other], inverse)).toThrow("Character source differs");
    expect(() => projectWarriorData(projected, { ...inverse, tags: [] })).toThrow();
    expect(() => projectWarriorData([dualista, other], {
      ...patch, after: { ...patch.after, secondaryWeapon: { ...patch.after.secondaryWeapon, bonus: 9 } },
    })).toThrow("reviewed weapon distribution");
    expect(() => buildWarriorDataProposal([{
      ...dualista, offenses: [{ ...offense, secondaryWeapon: weapon }],
    }])).toThrow("reviewed weapon pools differ");
  });

  it("copies a verified export without changing its manifest or other collections", () => {
    const root = mkdtempSync(join(tmpdir(), "warrior-data-test-"));
    roots.push(root);
    const source = join(root, "source");
    const out = join(root, "output");
    mkdirSync(source);
    const models = Prisma.dmmf.datamodel.models.map(model => model.name);
    const contents = models.map(model => ({
      model, rows: model === "Character" ? [dualista, other] : model === "Weapon" ? [{ id: "fixture-weapon" }] : [],
    }));
    for (const { model, rows } of contents) writeFileSync(join(source, model + ".json"), JSON.stringify(rows));
    writeFileSync(join(source, "_manifest.json"), JSON.stringify({
      createdAt: "2026-12-23T17:11:08.532Z", totalDocuments: 3,
      collections: contents.map(({ model, rows }) => ({ model, count: rows.length })),
    }));

    expect(() => rehearseWarriorData(source, join(source, "inside"))).toThrow("outside every source");
    expect(rehearseWarriorData(source, out)).toMatchObject({
      changedCollections: ["Character"], manifestUnchanged: true, reversalChecked: true, databaseWrites: 0,
    });
    for (const name of ["_manifest", ...models.filter(model => model !== "Character")])
      expect(readFileSync(join(out, "rehearsal", name + ".json"))).toEqual(readFileSync(join(source, name + ".json")));
    const audit = readFileSync(join(out, "audit.json"), "utf8");
    expect(audit).not.toContain("fixture-sensitive-field");
    expect(readFileSync(join(out, "patch.json"), "utf8")).not.toContain("fixture-sensitive-field");
    expect(JSON.parse(audit).primary).toMatchObject({ warriorCount: 2, balanceMissing: 2 });
    expect(() => rehearseWarriorData(source, out)).toThrow();
  });

  it("computes four sensitivity variants without treating a tie as a success", () => {
    expect(balanceSensitivity(8).map(row => [row.bonus, row.successfulFaces, row.totalFaces]))
      .toEqual([[0, 0, 6], [1, 0, 6], [3, 1, 6], [5, 3, 6]]);
    expect(balanceSensitivity(11).map(row => row.successfulFaces)).toEqual([0, 0, 0, 0]);
    expect(() => balanceSensitivity(8.5)).toThrow();
  });
});
