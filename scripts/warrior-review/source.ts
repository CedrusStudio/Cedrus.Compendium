import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { requirementsSchema } from "@/persistence/schemas/requirementSchema";
import { catalogKinds, type CatalogKind } from "./types";

const key = z.string().regex(/^\S+$/);
const strings = z.array(z.string());
const links = z.array(key);

// Project before doing any analysis. Never retain character names, free text,
// ownership keys or other character data in the working model.
const characterSchema = z.object({
  id: key, tags: strings,
  maneuversIds: links, stancesIds: links, statesIds: links, perksIds: links,
});

const entrySchema = z.object({
  id: key, name: z.string().regex(/\S/), grade: z.number().int().nonnegative(),
  description: z.string(), tags: strings, price: z.number().int(),
  structuredRequirements: z.unknown(), replaces: strings,
  castTime: z.string().optional(), cooldown: z.number().int().nullish(),
  effects: z.unknown(), simulatable: z.boolean().nullish(),
  unsupportedReason: z.string().nullish(), characterIds: links,
});

const manifestSchema = z.object({
  createdAt: z.iso.datetime(), totalDocuments: z.number().int().nonnegative(),
  collections: z.array(z.object({ model: z.string(), count: z.number().int().nonnegative() })),
});

export type CharacterLinks = z.infer<typeof characterSchema>;
export type Entry = Omit<z.infer<typeof entrySchema>, "structuredRequirements"> & {
  kind: CatalogKind;
  structuredRequirements: z.infer<typeof requirementsSchema>;
  invalidRequirements: boolean;
};
export type Source = {
  characters: CharacterLinks[];
  entries: Entry[];
  createdAt: string;
  manifestSha256: string;
  hashes: Record<string, string>;
};

function uniqueIds(model: string, rows: { id: string }[])
{
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error("Duplicate ID in " + model);
}

/** A read-only projection of an export. Deliberately validate only the five
 * selected collections, even when the manifest lists more application models. */
export function readSource(directory: string): Source
{
  if (!lstatSync(directory).isDirectory()) throw new Error("Expected an export directory");
  const hashes: Record<string, string> = {};
  function read(model: string): unknown
  {
    const file = join(directory, model + ".json");
    if (!lstatSync(file).isFile()) throw new Error("Expected a regular file for " + model);
    const bytes = readFileSync(file);
    hashes[model] = createHash("sha256").update(bytes).digest("hex");
    return JSON.parse(bytes.toString("utf8"));
  }

  const manifest = manifestSchema.parse(read("_manifest"));
  const counts = new Map(manifest.collections.map(c => [c.model, c.count]));
  if (counts.size !== manifest.collections.length ||
      manifest.totalDocuments !== manifest.collections.reduce((sum, c) => sum + c.count, 0))
  {
    throw new Error("Inconsistent export manifest");
  }

  function records(model: CatalogKind | "Character")
  {
    const data = read(model);
    if (!Array.isArray(data) || data.length !== counts.get(model)) throw new Error("Count mismatch for " + model);
    return data;
  }

  const characters = characterSchema.array().parse(records("Character"));
  uniqueIds("Character", characters);
  const entries = catalogKinds.flatMap(kind => {
    const rows = entrySchema.array().parse(records(kind));
    uniqueIds(kind, rows);
    return rows.map(row => {
      const parsed = requirementsSchema.safeParse(row.structuredRequirements ?? []);
      return {
        ...row, kind, structuredRequirements: parsed.success ? parsed.data : [],
        invalidRequirements: !parsed.success,
      };
    });
  });
  return { characters, entries, createdAt: manifest.createdAt, manifestSha256: hashes._manifest, hashes };
}
