import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { referencedPowerSpecifications, referencedPowerSpells } from "@/domain/characters/characterMembership";
import { readBackupSnapshot } from "@/infrastructure/data-quality/backupSnapshot";
import type { LinkFieldChange } from "./links";

const relations = {
  Weapon: "weaponsIds", Armor: "armorsIds", Shield: "shieldsIds", InventoryItem: "inventoryIds",
  Mount: "mountsIds", Spell: "spellsIds", PowerSpecification: "powerSpecificationsIds",
} as const;
const id = z.string().regex(/^\S+$/u);
const ids = id.array();
const named = z.object({ id, name: z.string() });
const lookup = named.extend({ characterIds: ids });
const profile = z.object({ id: z.string() }).array();
const power = named.extend({
  type: z.string(), level: z.number(), bonus: z.number(), essence: z.number(), description: z.string().nullable(),
  powerSpecificationId: id, spellsIds: ids,
});
const cardData = named.extend({
  raceId: id.nullish(), powers: power.array(),
  weaponsIds: ids, armorsIds: ids, shieldsIds: ids, inventoryIds: ids, mountsIds: ids, spellsIds: ids, powerSpecificationsIds: ids,
  offenses: profile, defaultOffenseId: z.string().nullish(), defenses: profile, defaultDefenseId: z.string().nullish(),
  buffProfiles: profile, activeBuffProfileIds: ids, stanceModifierProfiles: profile, activeStanceModifierProfileIds: ids,
  stateModifierProfiles: profile, activeStateModifierProfileIds: ids, otherModifierProfiles: profile, activeOtherModifierProfileIds: ids,
});

function uniqueRows<T extends { id: string }>(rows: T[], model: string): T[]
{
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error(`Duplicate ID in ${model}`);
  return rows;
}

function unavailableProfiles(card: z.infer<typeof cardData>)
{
  const selections = {
    defaultOffenseId: [card.offenses, card.defaultOffenseId ? [card.defaultOffenseId] : []],
    defaultDefenseId: [card.defenses, card.defaultDefenseId ? [card.defaultDefenseId] : []],
    activeBuffProfileIds: [card.buffProfiles, card.activeBuffProfileIds],
    activeStanceModifierProfileIds: [card.stanceModifierProfiles, card.activeStanceModifierProfileIds],
    activeStateModifierProfileIds: [card.stateModifierProfiles, card.activeStateModifierProfileIds],
    activeOtherModifierProfileIds: [card.otherModifierProfiles, card.activeOtherModifierProfileIds],
  } satisfies Record<string, [z.infer<typeof profile>, string[]]>;
  return Object.entries(selections).flatMap(([field, [profiles, selected]]) => {
    const invalid = selected.filter(id => profiles.filter(profile => profile.id === id).length !== 1);
    const duplicate = [...new Set(profiles.map(profile => profile.id))].filter(id =>
      profiles.filter(profile => profile.id === id).length > 1);
    return invalid.length || duplicate.length ? [{ characterId: card.id, characterName: card.name, field, invalid, duplicate }] : [];
  });
}

export function inspectOtherLinks(directory: string, expectedHashes: Readonly<Record<string, string>>, history: readonly string[])
{
  const supplementalModels = new Set(["Character", "Race", ...Object.keys(relations)]);
  const collections = new Map<string, Record<string, unknown>[]>();
  const sourceHashes: Record<string, string> = {};
  readBackupSnapshot(directory, { exact: true, onCollection(model, rows, hash) {
    if (expectedHashes[model] && expectedHashes[model] !== hash) throw new Error(`Export changed while reading ${model}`);
    if (supplementalModels.has(model)) collections.set(model, rows);
    sourceHashes[model] = hash;
  } });
  const manifestHash = createHash("sha256").update(readFileSync(join(directory, "_manifest.json"))).digest("hex");
  if (expectedHashes._manifest !== manifestHash) throw new Error("Export manifest changed while reading links");

  const cards = uniqueRows(cardData.array().parse(collections.get("Character")), "Character");
  const characters = new Map(cards.map(card => [card.id, card]));
  const races = new Set(uniqueRows(named.array().parse(collections.get("Race")), "Race").map(row => row.id));
  const fields: LinkFieldChange[] = [];
  const checks = Object.entries(relations).map(([model, field]) => {
    const rows = uniqueRows(lookup.array().parse(collections.get(model)), model);
    const byId = new Map(rows.map(row => [row.id, row]));
    const quarantined = [];
    const unresolvedDirect = [];
    const missingReverse = [];
    const legacyFlatOnly = [];
    const nestedOnly = [];
    const unresolvedNested = [];
    for (const card of cards)
    {
      const current = card[field];
      const flat = new Set(current);
      const nested = model === "Spell" ? referencedPowerSpells(card.powers)
        : model === "PowerSpecification" ? referencedPowerSpecifications(card.powers) : undefined;
      const additions = [];
      for (const rankId of flat)
      {
        const row = byId.get(rankId);
        const finding = { characterId: card.id, characterName: card.name, targetId: rankId };
        if (!row)
        {
          if (nested?.has(rankId)) unresolvedDirect.push(finding);
          else additions.push(finding);
          continue;
        }
        if (!row.characterIds.includes(card.id)) missingReverse.push({ ...finding, targetName: row.name });
        if (nested && !nested.has(rankId)) legacyFlatOnly.push({ ...finding, targetName: row.name });
      }
      for (const rankId of nested ?? [])
      {
        const target = byId.get(rankId);
        if (!target) unresolvedNested.push({ characterId: card.id, characterName: card.name, targetId: rankId });
        else if (!flat.has(rankId)) nestedOnly.push({ characterId: card.id, characterName: card.name, targetId: rankId, targetName: target.name });
      }
      if (additions.length)
      {
        const removed = new Set(additions.map(finding => finding.targetId));
        fields.push({ model: "Character", id: card.id, field, before: current, after: current.filter(id => !removed.has(id)) });
        quarantined.push(...additions);
      }
    }
    const orphanReverse = [];
    const otherReverseOnly = [];
    for (const row of rows)
    {
      const orphan = row.characterIds.filter(id => !characters.has(id));
      if (orphan.length)
      {
        fields.push({ model, id: row.id, field: "characterIds", before: row.characterIds,
          after: row.characterIds.filter(id => characters.has(id)) });
        orphanReverse.push(...orphan.map(characterId => ({ characterId, targetId: row.id, targetName: row.name })));
      }
      for (const characterId of new Set(row.characterIds))
      {
        const card = characters.get(characterId);
        if (card && !card[field].includes(row.id))
          otherReverseOnly.push({ characterId, characterName: card.name, targetId: row.id, targetName: row.name });
      }
    }
    const missing = new Set(quarantined.map(link => link.targetId));
    const historicalTargets = missing.size ? history.map(directory => {
      const file = join(directory, model + ".json");
      const bytes = readFileSync(file);
      const rows = named.array().parse(JSON.parse(bytes.toString("utf8")));
      return { file, sha256: createHash("sha256").update(bytes).digest("hex"), matches: rows.filter(row => missing.has(row.id)) };
    }) : [];
    return { model, field, quarantined, unresolvedDirect, unresolvedNested, missingReverse, legacyFlatOnly, nestedOnly,
      orphanReverse, otherReverseOnly, historicalTargets };
  });
  const unresolvedRaces = cards.filter(card => card.raceId && !races.has(card.raceId))
    .map(({ id: characterId, name: characterName, raceId }) => ({ characterId, characterName, raceId }));
  return { fields, characterNames: Object.fromEntries(cards.map(({ id, name }) => [id, name])), sourceHashes, checks,
    unresolvedRaces, profiles: cards.flatMap(unavailableProfiles) };
}
