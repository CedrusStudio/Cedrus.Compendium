import { POWER_SCALES } from "@/domain/ai-character-generation/powerTiers";
import { rankedEntriesOf } from "@/domain/requirements/Requirement";
import { normalizeRequirementText } from "@/domain/requirements/normalizeRequirementText";
import { linkGraph, membership } from "./relationship-links";
import { catalogKinds, type CatalogKind, type Scope } from "./types";
import type { Entry, Source } from "./source";

// Suggestions only. A matching tag cannot establish ownership or eligibility.
const martialTags = new Set([
  "walka-wręcz", "fechtunek", "fortel", "tarcze", "parowanie", "dystans", "łucznictwo",
  "broń", "krytyk", "ofensywa", "defensywa",
]);

export function familyKey(entry: Pick<Entry, "kind" | "name">): string
{
  return JSON.stringify([entry.kind, entry.name]);
}

type Usage = {
  users: number;
  warriors: number;
  scope: Scope;
  scopeReasons: string[];
};

export type WarriorAssignmentAnomalies = {
  missing: number;
  uniqueMissingIds: number;
  affectedWarriors: number;
  duplicateReferences: number;
  reverseOnly: number;
  missingReverse: number;
  missingRefs: { id: string; affectedWarriors: number }[];
};

export function warriorCardIds(source: Source): Set<string>
{
  const scale = POWER_SCALES.find(s => s.category === "wojownik");
  if (!scale) throw new Error("Missing warrior scale");
  const tagSet = new Set(scale.tags);
  return new Set(source.characters.filter(c =>
    c.tags.some(tag => tagSet.has(tag.trim().toLowerCase()))).map(c => c.id));
}

// Count each card once per rank. Reverse IDs are a consistency check only.
export function classify(source: Source)
{
  const warriorIds = warriorCardIds(source);
  const warnings: string[] = [];
  const usage = new Map<Entry, Usage>();
  const direct = new Set<string>();
  const warriorAnomalies = new Map<CatalogKind, WarriorAssignmentAnomalies>();

  for (const kind of catalogKinds)
  {
    const graph = linkGraph(source, kind);
    const isWarrior = ({ characterId }: { characterId: string }) => warriorIds.has(characterId);
    const extraOccurrences = (links: { count: number }[]) => links.reduce((sum, { count }) => sum + count - 1, 0);
    const duplicate = extraOccurrences(graph.duplicateForward);
    const warriorDuplicates = extraOccurrences(graph.duplicateForward.filter(isWarrior));
    const warriorMissing = new Map<string, number>();
    const affectedWarriors = new Set<string>();
    for (const { characterId, rankId } of graph.broken.filter(isWarrior))
    {
      warriorMissing.set(rankId, (warriorMissing.get(rankId) ?? 0) + 1);
      affectedWarriors.add(characterId);
    }

    let missingReverse = 0;
    let reverseOnly = 0;
    let warriorMissingReverse = 0;
    let warriorReverseOnly = 0;
    for (const { entry, forward: owners, missingReverse: absent, reverseOnly: extra } of graph.ranks.values())
    {
      missingReverse += absent.length;
      reverseOnly += extra.length;
      warriorMissingReverse += absent.filter(isWarrior).length;
      warriorReverseOnly += extra.filter(isWarrior).length;
      const warriors = [...owners.keys()].filter(id => warriorIds.has(id)).length;
      if (warriors) direct.add(familyKey(entry));
      const scope: Scope = !warriors ? "other" : warriors < owners.size ? "shared" : "warrior";
      const scopeReasons = [`Przypisania na kartach wojowników: ${warriors} z ${owners.size}.`];
      if (absent.length || extra.length) scopeReasons.push(`Brak w odwrotnym wykazie: ${absent.length}. Tylko w odwrotnym wykazie: ${extra.length}.`);
      usage.set(entry, { users: owners.size, warriors, scope, scopeReasons });
    }
    const missingRefs = [...warriorMissing.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([id, affectedWarriors]) => ({ id, affectedWarriors }));
    warriorAnomalies.set(kind, {
      missing: missingRefs.reduce((sum, ref) => sum + ref.affectedWarriors, 0),
      uniqueMissingIds: missingRefs.length,
      affectedWarriors: affectedWarriors.size,
      duplicateReferences: warriorDuplicates,
      reverseOnly: warriorReverseOnly,
      missingReverse: warriorMissingReverse,
      missingRefs,
    });
    const unresolved = graph.broken.length;
    if (unresolved || missingReverse || reverseOnly || duplicate)
    {
      warnings.push(`${kind} · nieznane odwołania na kartach: ${unresolved}, powtórzone: ${duplicate}, brak wpisu odwrotnego: ${missingReverse}, tylko odwrotne: ${reverseOnly}.`);
    }
  }

  const links = linkedFamilies(source.entries, direct, warnings);
  for (const entry of source.entries)
  {
    const item = usage.get(entry)!;
    const family = familyKey(entry);
    if (item.warriors) continue;
    const tags = entry.tags.filter(t => martialTags.has(t.trim().toLowerCase()));
    const causes = links.get(family);
    if (direct.has(family))
    {
      item.scope = "related";
      item.scopeReasons.push("Inna ranga tej rodziny występuje na karcie wojownika.");
    }
    else if (causes)
    {
      item.scope = "linked";
      item.scopeReasons.push(...causes);
    }
    else if (tags.length)
    {
      item.scope = "candidate";
      item.scopeReasons.push("Tagi do sprawdzenia: " + tags.join(", "));
    }
  }
  return { usage, warriors: warriorIds.size, warnings, warriorAnomalies };
}

// One hop in either direction. A ranked prerequisite is evidence of a
// relationship to the family, not evidence that a specific rank is equipped.
function linkedFamilies(entries: Entry[], direct: Set<string>, warnings: string[])
{
  const names = new Map<string, Set<string>>();
  const indexKey = (kind: CatalogKind, name: string) => JSON.stringify([kind, normalizeRequirementText(name)]);
  for (const entry of entries)
  {
    const key = indexKey(entry.kind, entry.name);
    const values = names.get(key) ?? new Set<string>();
    values.add(familyKey(entry));
    names.set(key, values);
  }
  const links = new Map<string, Set<string>>();
  let unresolved = 0;
  function link(from: string, to: string, reason: string)
  {
    if (!direct.has(from) || direct.has(to)) return;
    if (!links.has(to)) links.set(to, new Set());
    links.get(to)!.add(reason);
  }
  for (const entry of entries)
  {
    const origin = familyKey(entry);
    function connect(kind: CatalogKind, name: string, relation: string)
    {
      const target = names.get(indexKey(kind, name));
      if (!target || target.size !== 1) { unresolved++; return; }
      const [family] = target;
      link(origin, family, `${relation} w rodzinie „${entry.name}” (ranga ${entry.grade}).`);
      link(family, origin, `${relation} dotyczące rodziny „${name}” (w randze ${entry.grade}).`);
    }
    for (const req of (entry.structuredRequirements ?? []).flatMap(rankedEntriesOf))
    {
      const kind = catalogKinds.find(k => membership[k] === req.group);
      if (kind) connect(kind, req.targetKey, "Wymaganie");
    }
    for (const name of entry.replaces) connect(entry.kind, name, "Zastąpienie");
  }
  if (unresolved) warnings.push(`Nierozpoznane lub niejednoznaczne odwołania do rodzin: ${unresolved}.`);
  return links;
}
