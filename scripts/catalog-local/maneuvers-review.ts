import { realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { flattenEffects } from "@/domain/combat-lab/effects/Effect";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { canonicalJson, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import { readBackupSnapshot } from "@/infrastructure/data-quality/backupSnapshot";
import { classifyManeuver } from "../classify-maneuvers";
import { maneuverProjection, readCatalogManeuver, reviewCatalogManeuver } from "./maneuvers";

function verifyManeuvers(directory: string)
{
  let records: Record<string, unknown>[] = [];
  let inputSha256 = "";
  const manifest = readBackupSnapshot(directory, { exact: true, onCollection(model, rows, hash) {
    if (model === "Maneuver")
    {
      records = rows;
      inputSha256 = hash;
    }
  } });
  if (!inputSha256 || !records.length) throw new Error("Missing maneuver collection.");

  const ids = new Set<string>();
  const inventory = new Set<string>();
  const supportCounts: Record<string, number> = {};
  const classificationTransitions: Record<string, number> = {};
  const rows = records.map(record => {
    const { definition: source } = readCatalogManeuver(record);
    const key = canonicalJson([source.name, source.grade]);
    if (ids.has(source.id) || inventory.has(key)) throw new Error("Duplicate maneuver identity.");
    ids.add(source.id);
    inventory.add(key);
    const { patch, support, reason } = reviewCatalogManeuver(record);
    const after = { ...record, ...patch };
    const beforeSnapshot = reviewSnapshot(record);
    const afterSnapshot = reviewSnapshot(after);
    const { definition: candidate } = readCatalogManeuver(after);
    if (canonicalJson(beforeSnapshot.context) !== canonicalJson(afterSnapshot.context))
      throw new Error("A proposal changed catalog context.");
    if (Object.keys(reviewCatalogManeuver(after).patch).length)
      throw new Error("A second editorial pass changed a proposal.");
    const beforeProjection = maneuverProjection(source);
    const afterProjection = maneuverProjection(candidate);
    if (Object.keys(patch).every(field => field === "description") &&
      canonicalJson(afterProjection) !== canonicalJson(beforeProjection))
      throw new Error("An editorial change modified the duel projection.");
    if (Object.hasOwn(patch, "effects"))
    {
      const parsed = effectsAuthoringSchema.parse(after.effects);
      if (flattenEffects(parsed).some(effect => effect.type === "damage"))
        throw new Error("A new mapping would create an independent damage source.");
    }
    if (source.name === "Chwytne Szpony")
    {
      if (canonicalJson(maneuverProjection(source, true)) !== canonicalJson(maneuverProjection(candidate, true)) ||
        !afterProjection.unsupported || afterProjection.effects.length ||
        candidate.effects.some(effect => effect.type === "damage"))
        throw new Error("The authored claw marker changed its declaration gate or exposes a separate hit.");
    }

    const tierBefore = classifyManeuver(source.description).tier;
    const tierAfter = classifyManeuver(candidate.description).tier;
    const transition = tierBefore + " to " + tierAfter;
    classificationTransitions[transition] = (classificationTransitions[transition] ?? 0) + 1;
    supportCounts[support] = (supportCounts[support] ?? 0) + 1;
    return {
      id: source.id, name: source.name, grade: source.grade, expectedHash: beforeSnapshot.hash,
      before: beforeSnapshot.content, patch, support, reason,
      beforeProjection, afterProjection, tierBefore, tierAfter,
    };
  });

  return {
    inputSha256, exportCreatedAt: manifest.createdAt, rows, classificationTransitions,
    summary: {
      examined: rows.length, changedDescriptions: rows.filter(row => Object.hasOwn(row.patch, "description")).length,
      changedEffects: rows.filter(row => Object.hasOwn(row.patch, "effects")).length,
      changedRows: rows.filter(row => Object.keys(row.patch).length > 0).length,
      support: supportCounts, databaseWrites: 0,
    },
  };
}

try
{
  const { values } = parseArgs({ options: {
    "from-backup": { type: "string" }, out: { type: "string" },
  } });
  const { "from-backup": directory, out } = values;
  if (!directory || !out) throw new Error("Missing parameters.");
  const output = resolve(out);
  const target = join(realpathSync(dirname(output)), basename(output));
  const path = relative(realpathSync(directory), target);
  if (!path || (path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path)))
    throw new Error("Keep the review outside the frozen export.");

  const report = verifyManeuvers(directory);
  writeFileSync(target, JSON.stringify(report, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify(report.summary));
}
catch (error)
{
  // Report only our stable validation errors. The source and Zod diagnostics may contain private values.
  const invariant = error instanceof Error && [
    "Missing maneuver collection.", "Duplicate maneuver identity.", "A proposal changed catalog context.",
    "A second editorial pass changed a proposal.", "An editorial change modified the duel projection.",
    "A new mapping would create an independent damage source.",
    "The authored claw marker changed its declaration gate or exposes a separate hit.",
  ].includes(error.message) ? " " + error.message : "";
  console.error("Could not verify the maneuver review. Check --from-backup (full frozen export) and --out (new private filename outside the export)." + invariant);
  process.exitCode = 1;
}
