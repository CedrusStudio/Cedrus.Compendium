import { createHash } from "node:crypto";
import { lstat, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  perkEffectCatalogSchema, perkEffectDigestSchema, perkEffectsVersion, type PerkEffectCatalogDocument,
} from "@/domain/characters/combat/perkEffects";
import { canonicalJson } from "@/domain/data-quality/dataChangeSet";
import { backupManifestFile, readBackupSnapshot } from "@/infrastructure/data-quality/backupSnapshot";
import { inspectPerkEffectCard, perkEffectCardChoicesSchema, perkEffectCardSchema } from "./perkEffectsCards";
import { compilePerkRank } from "./perkEffectsRules";
import { outsideSources } from "./rehearse";

const rankSourceSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), grade: z.number().int().min(0),
  description: z.string().min(1).refine(value => value.trim().length > 0),
});
const idSchema = z.object({ id: z.string().min(1) });
const sha256 = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");

async function snapshot(directory: string)
{
  const path = join(directory, backupManifestFile);
  const manifestSha256 = sha256(await readFile(path));
  let perks: { rows: Record<string, unknown>[]; hash: string } | undefined;
  let characters: typeof perks;
  let maneuvers: typeof perks;
  const manifest = readBackupSnapshot(directory, { exact: true, onCollection(model, rows, hash) {
    if (model === "Perk") perks = { rows, hash };
    if (model === "Character") characters = { rows, hash };
    if (model === "Maneuver") maneuvers = { rows, hash };
  } });
  if (!perks || !characters || !maneuvers) throw new Error("Missing perk, character or maneuver collection.");
  if (sha256(await readFile(path)) !== manifestSha256) throw new Error("The backup manifest changed during verification.");
  return {
    source: {
      exportCreatedAt: manifest.createdAt, manifestSha256,
      perksSha256: perks.hash, charactersSha256: characters.hash, maneuversSha256: maneuvers.hash,
    },
    perks: perks.rows, characters: characters.rows, maneuvers: maneuvers.rows,
  };
}

function compile({ source, perks }: Awaited<ReturnType<typeof snapshot>>): PerkEffectCatalogDocument
{
  const ranks = z.array(rankSourceSchema).parse(perks).map(({ id, name, grade, description }) => {
    const effects = compilePerkRank({ name, grade, description });
    const unmapped = effects.filter(effect => effect.application === "unsupported").length;
    const coverage = unmapped === 0 ? "complete" : unmapped === effects.length ? "unsupported" : "partial";
    return { id, name, grade, descriptionSha256: sha256(description), coverage, effects };
  });
  return perkEffectCatalogSchema.parse({ kind: "compendiumPerkEffects", version: perkEffectsVersion, source, ranks });
}

function requireMatchingCatalog(input: Awaited<ReturnType<typeof snapshot>>, document: PerkEffectCatalogDocument)
{
  const supplied = perkEffectCatalogSchema.parse(document);
  const expected = compile(input);
  if (canonicalJson(supplied.source) !== canonicalJson(expected.source))
    throw new Error("The perk effect document references a different backup.");
  if (canonicalJson(supplied.ranks) !== canonicalJson(expected.ranks))
    throw new Error("The perk effect document does not reproduce the current versioned rules.");
}

export async function compilePerkEffects(directory: string): Promise<PerkEffectCatalogDocument>
{
  return compile(await snapshot(directory));
}

export async function writePerkEffects(directory: string, file: string): Promise<{ document: PerkEffectCatalogDocument; sha256: string }>
{
  outsideSources(file, [directory]);
  const document = await compilePerkEffects(directory);
  const bytes = JSON.stringify(document, null, 2) + "\n";
  await writeFile(file, bytes, { flag: "wx", mode: 0o600 });
  return { document, sha256: sha256(bytes) };
}

/** The expected digest belongs in the receipt that references this private document. */
export async function readPerkEffects(file: string, directory: string, expectedSha256: string): Promise<PerkEffectCatalogDocument>
{
  perkEffectDigestSchema.parse(expectedSha256);
  if (!(await lstat(file)).isFile()) throw new Error("Select a regular perk effect document.");
  const bytes = await readFile(file);
  if (sha256(bytes) !== expectedSha256) throw new Error("Perk effect document hash mismatch.");
  const document = perkEffectCatalogSchema.parse(JSON.parse(bytes.toString("utf8")));
  requireMatchingCatalog(await snapshot(directory), document);
  return document;
}

function unique<T>(items: readonly T[], key: (item: T) => string, label: string)
{
  const index = new Map(items.map(item => [key(item), item]));
  if (index.size !== items.length) throw new Error(`Duplicate ${label}.`);
  return index;
}

export async function verifyPerkEffectCards(directory: string, document: PerkEffectCatalogDocument, selections: unknown = [])
{
  const input = await snapshot(directory);
  requireMatchingCatalog(input, document);
  const ranks = unique(document.ranks, rank => rank.id, "perk ID");
  const cards = unique(z.array(perkEffectCardSchema).parse(input.characters), card => card.id, "character ID");
  const maneuvers = new Set(unique(z.array(idSchema).parse(input.maneuvers), maneuver => maneuver.id, "maneuver ID").keys());
  const choices = unique(z.array(perkEffectCardChoicesSchema).parse(selections), row => row.characterId, "character choice record");
  for (const [id, row] of choices)
  {
    if (!cards.has(id)) throw new Error("Choices refer to an absent character.");
    unique(row.weaponFocus ?? [], choice => choice.profileId, "focus choice for one profile");
    unique(row.sheetBaselines ?? [], item => JSON.stringify([item.perkId, item.field]), "baseline for one perk and field");
  }
  const findings = [...cards.values()].map(card => inspectPerkEffectCard(card, ranks, maneuvers, choices.get(card.id)));
  const count = (value: (item: typeof findings[number]) => number) => findings.reduce((total, item) => total + value(item), 0);
  return {
    kind: "compendiumPerkEffectCards" as const, version: perkEffectsVersion, source: document.source,
    summary: {
      ranks: document.ranks.length,
      completeRanks: document.ranks.filter(rank => rank.coverage === "complete").length,
      partialRanks: document.ranks.filter(rank => rank.coverage === "partial").length,
      unsupportedRanks: document.ranks.filter(rank => rank.coverage === "unsupported").length,
      cards: findings.length, assigned: count(item => item.assigned), active: count(item => item.active.length),
      unknownIds: count(item => item.unknownIds.length), duplicateIds: count(item => item.duplicateIds.length),
      shadowedIds: count(item => item.shadowedIds.length), sheet: count(item => item.sheet.length),
      static: count(item => item.statics.length), event: count(item => item.events.length),
      choice: count(item => item.choices.length), unsupported: count(item => item.unsupported.length),
      baselineChecks: count(item => item.sheet.reduce((sum, entry) => sum + entry.baselineChecks.length, 0)),
      rejectedChoices: count(item => item.choices.reduce((sum, entry) => sum + entry.checks.filter(check =>
        check.status === "ambiguousProfile" || check.status === "ineligible" || check.status === "unassignedOrMissing").length, 0)),
      differingBaselines: count(item => item.sheet.reduce((sum, entry) => sum + entry.baselineChecks.filter(check => check.status === "differs").length, 0)),
      unknownChoices: count(item => item.unmatchedChoices.length), unmatchedBaselines: count(item => item.unmatchedBaselines.length),
    },
    cards: findings,
  };
}

export type PerkEffectCardReport = Awaited<ReturnType<typeof verifyPerkEffectCards>>;
