import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { allowedCastTimes } from "@/domain/characters/Castable";
import {
  prepareWarriorManeuver, warriorManeuverReviews, w9WarriorManeuverReviews, w10WarriorManeuverReviews, w12WarriorManeuverReviews,
} from "@/domain/combat-lab/engine/warriorManeuvers";
import { requirementsSchema } from "@/persistence/schemas/requirementSchema";

const reviewBatches = {
  w1: { reviews: warriorManeuverReviews, inventory: "five maneuver families against W1" },
  w9: { reviews: w9WarriorManeuverReviews, inventory: "four W9 maneuver families against the W1 export" },
  w10: { reviews: w10WarriorManeuverReviews, inventory: "five W10 maneuver families against the W1 export" },
  w12: { reviews: w12WarriorManeuverReviews, inventory: "eight W12 maneuver families against the W1 export" },
};

const identitySchema = z.object({
  id: z.string().regex(/^\S+$/),
  name: z.string(),
  grade: z.number().int(),
});

const reviewSourceSchema = identitySchema.extend({
  description: z.string(),
  castTime: z.enum(allowedCastTimes),
  cooldown: z.number().int(),
  price: z.number().int(),
  tags: z.array(z.string()),
  replaces: z.array(z.string()),
  structuredRequirements: z.unknown(),
  effects: z.array(z.never()).nullish(),
  simulatable: z.null().optional(),
  unsupportedReason: z.null().optional(),
});

function exportManeuverReview(directory: string, revision: string, destination: string, reviews: typeof warriorManeuverReviews)
{
  if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error("Specify a full source revision.");
  const source = join(directory, "Maneuver.json");
  if (!lstatSync(directory).isDirectory() || !lstatSync(source).isFile())
    throw new Error("Expected an export directory with a regular Maneuver.json.");
  const input = readFileSync(source);
  const records = z.array(z.unknown()).parse(JSON.parse(input.toString("utf8")));
  const identities = records.map(record => identitySchema.parse(record));
  if (new Set(identities.map(row => row.id)).size !== identities.length)
    throw new Error("Duplicate maneuver IDs.");
  const families = new Set(reviews.map(review => review.name));
  const candidates = identities.flatMap((row, index) => families.has(row.name) ? [{ ...row, record: records[index] }] : []);
  const rows = reviews.map(review => {
    const matches = candidates.filter(row => row.name === review.name && row.grade === review.grade);
    if (matches.length !== 1) throw new Error("Warrior maneuver family inventory changed.");
    const row = reviewSourceSchema.parse(matches[0]!.record);
    const structuredRequirements = requirementsSchema.parse(row.structuredRequirements ?? []);
    const prepared = prepareWarriorManeuver({
      ...row, structuredRequirements, effects: [], hardRequirements: [], cost: { castTime: row.castTime },
      simulatable: undefined, unsupportedReason: undefined,
    });
    if (prepared.warrior !== review.rule) throw new Error("Warrior maneuver source requires review.");
    return {
      ...row, proposal: prepared.description, rule: prepared.warrior,
      ...(prepared.unsupportedReason && { duelOmissionReason: prepared.unsupportedReason }),
    };
  });
  if (candidates.length !== rows.length) throw new Error("Warrior maneuver family inventory changed.");

  const output = resolve(destination);
  const physical = join(realpathSync(dirname(output)), basename(output));
  const path = relative(realpathSync(directory), physical);
  if (path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path))
    throw new Error("Review output cannot be inside the export.");

  const receipt = {
    schemaVersion: 1, status: "draft", sourceRevision: revision,
    inputSha256: createHash("sha256").update(input).digest("hex"),
    databaseWrites: 0, rows,
  };
  writeFileSync(output, JSON.stringify(receipt, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  return { rows: rows.length, changed: rows.filter(row => row.description !== row.proposal).length };
}

let batch: keyof typeof reviewBatches = "w1";
try
{
  const { values, tokens } = parseArgs({
    options: {
      "from-backup": { type: "string" }, "source-revision": { type: "string" }, out: { type: "string" },
      w9: { type: "boolean" }, w10: { type: "boolean" }, w12: { type: "boolean" },
    },
    tokens: true,
  });
  const selectedBatches = (["w9", "w10", "w12"] as const).filter(key => values[key]);
  if (selectedBatches.length > 1) throw new Error("Select one review batch.");
  batch = selectedBatches.at(0) ?? "w1";
  if (tokens.length !== (batch === "w1" ? 3 : 4) || !values["from-backup"] || !values["source-revision"] || !values.out)
    throw new Error("Incomplete arguments.");
  const { reviews } = reviewBatches[batch];
  console.log(JSON.stringify(exportManeuverReview(values["from-backup"], values["source-revision"], values.out, reviews), null, 2));
}
catch
{
  // Validation can include fragments of the source catalog. Do not copy them to logs.
  const familyCheck = `Verify the ${reviewBatches[batch].inventory}.`;
  console.error("Offline maneuver review failed. Check --from-backup (Maneuver.json), --source-revision (40 hex), and --out (new file outside the export, existing parent). " + familyCheck);
  process.exitCode = 1;
}
