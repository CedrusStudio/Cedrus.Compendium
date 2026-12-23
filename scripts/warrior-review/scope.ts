import { POWER_SCALES } from "@/domain/ai-character-generation/powerTiers";
import type { MembershipKind } from "@/domain/characters/characterMembership";
import { rankedEntriesOf } from "@/domain/requirements/Requirement";
import { normalizeRequirementText } from "@/domain/requirements/normalizeRequirementText";
import { catalogKinds, type CatalogKind, type Scope } from "./types";
import type { Entry, Source } from "./source";

const membership: Record<CatalogKind, MembershipKind> = {
  Maneuver: "maneuvers", Stance: "stances", State: "states", Perk: "perks",
};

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

// Count each card once per rank. Reverse IDs are a consistency check only.
export function classify(source: Source)
{
  const scale = POWER_SCALES.find(s => s.category === "wojownik");
  if (!scale) throw new Error("Missing warrior scale");
  const tagSet = new Set(scale.tags);
  const warriorIds = new Set(source.characters.filter(c =>
    c.tags.some(tag => tagSet.has(tag.trim().toLowerCase()))).map(c => c.id));
  const warnings: string[] = [];
  const usage = new Map<Entry, Usage>();
  const direct = new Set<string>();
  const warriorAnomalies = new Map<CatalogKind, WarriorAssignmentAnomalies>();

  for (const kind of catalogKinds)
  {
    const entries = source.entries.filter(item => item.kind === kind);
    const cards = new Map(entries.map(entry => [entry.id, new Set<string>()]));
    let unresolved = 0;
    let duplicate = 0;
    let warriorDuplicates = 0;
    const warriorMissing = new Map<string, number>();
    const affectedWarriors = new Set<string>();
    for (const card of source.characters)
    {
      const ids = card[`${membership[kind]}Ids`];
      const unique = new Set(ids);
      const repeated = ids.length - unique.size;
      duplicate += repeated;
      const isWarrior = warriorIds.has(card.id);
      if (isWarrior) warriorDuplicates += repeated;
      for (const id of unique)
      {
        const owners = cards.get(id);
        if (owners) owners.add(card.id);
        else
        {
          unresolved++;
          if (isWarrior)
          {
            warriorMissing.set(id, (warriorMissing.get(id) ?? 0) + 1);
            affectedWarriors.add(card.id);
          }
        }
      }
    }

    let missingReverse = 0;
    let reverseOnly = 0;
    let warriorMissingReverse = 0;
    let warriorReverseOnly = 0;
    for (const entry of entries)
    {
      const owners = cards.get(entry.id)!;
      const inverse = new Set(entry.characterIds);
      const absent = [...owners].filter(id => !inverse.has(id));
      const extra = [...inverse].filter(id => !owners.has(id));
      missingReverse += absent.length;
      reverseOnly += extra.length;
      warriorMissingReverse += absent.filter(id => warriorIds.has(id)).length;
      warriorReverseOnly += extra.filter(id => warriorIds.has(id)).length;
      const warriors = [...owners].filter(id => warriorIds.has(id)).length;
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
