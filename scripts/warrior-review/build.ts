import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { inspectComplexRules, inspectIncompleteEffects } from "@/domain/data-quality/warriorComplexReview";
import { auditPerkMechanics } from "@/domain/data-quality/warriorPerkAudit";
import { reviewDescription } from "@/domain/data-quality/warriorDescriptions";
import { normalizeRequirementText } from "@/domain/requirements/normalizeRequirementText";
import { classify, familyKey } from "./scope";
import { catalogKinds, type CatalogReview, type Mapping, type ReviewRow } from "./types";
import type { Entry, Source } from "./source";

function inspectEffects(entry: Entry, notes: string[]): Mapping
{
  if (entry.kind === "Perk") return "not-modeled";
  const parsed = effectsAuthoringSchema.safeParse(entry.effects ?? []);
  if (!parsed.success)
  {
    notes.push("Zapis efektów nie przechodzi walidacji schematu autora.");
    return "invalid";
  }
  if (entry.simulatable === false)
  {
    if (parsed.data.length) notes.push("Zachowane efekty są wyłączone w symulacji.");
    if (!entry.unsupportedReason?.trim()) notes.push("Brak uzasadnienia wyłączenia.");
    return "unsupported";
  }
  if (entry.unsupportedReason?.trim()) notes.push("Podano powód wyłączenia bez jawnego wyłączenia.");
  if (!parsed.data.length)
  {
    if (entry.simulatable) notes.push("Wpis oznaczony jako symulowalny nie zawiera efektów.");
    return "missing";
  }
  if (entry.simulatable == null) notes.push("Zapisano efekty bez jawnej kwalifikacji.");
  const omissions = inspectIncompleteEffects(entry.description, parsed.data);
  notes.push(...omissions);
  return omissions.length ? "incomplete" : "present";
}

function digitTokens(text: string): string
{
  return JSON.stringify(text.match(/\d+/g)?.sort() ?? []);
}

function metadata(entry: Entry): string[]
{
  const result = [`Cena: ${entry.price}`];
  if (entry.castTime) result.push("Czas wykonania: " + entry.castTime);
  if (entry.kind === "Maneuver") result.push("Odnowienie: " + (entry.cooldown ?? "brak wartości"));
  if (entry.tags.length) result.push("Tagi: " + entry.tags.join(", "));
  if (entry.replaces.length) result.push("Zastępuje: " + entry.replaces.join(", "));
  if (entry.structuredRequirements.length) result.push("Wymagania: " + JSON.stringify(entry.structuredRequirements));
  if (entry.unsupportedReason) result.push("Powód wyłączenia: " + entry.unsupportedReason);
  return result;
}

const terminology: [RegExp, string][] = [
  [/odpornoś/iu, "odporność"], [/niewrażliwoś/iu, "niewrażliwość"],
  [/redukcj/iu, "redukcja"], [/blokowan/iu, "blokowanie"],
  [/parowan/iu, "parowanie"], [/unik/iu, "unik"],
  [/ko(?:ść|ści|ścią|ściach|śćmi) broni/iu, "kość broni"],
  [/ko(?:ść|ści|ścią|ściach|śćmi) obrażeń/iu, "kość obrażeń"],
  [/\b(?:lub|albo)\b/iu, "wybór"], [/nie może|nie wolno|zakaz/iu, "zakaz"],
];

// Report differences, including intentional ones. Never infer a missing rank or
// linearly extrapolate a higher grade from its neighbours.
function compareFamily(family: Entry[], rows: ReviewRow[]): string[]
{
  const notes: string[] = [];
  if (family.length === 1) return notes;
  const grades = family.map(e => e.grade);
  if (new Set(grades).size !== grades.length)
    notes.push("Powtarzająca się ranga w rodzinie. Sprawdź odrębne identyfikatory.");
  if (grades.some((g, i) => i > 0 && g > grades[i-1] + 1))
    notes.push("Nieciągła numeracja rang. Sprawdź źródło.");
  if (new Set(family.map(e => JSON.stringify([...e.tags].sort()))).size > 1)
    notes.push("W rodzinie zmienia się zestaw tagów.");
  const descriptions = family.map(e => normalizeRequirementText(e.description));
  if (new Set(descriptions).size < family.length) notes.push("Część rang ma ten sam opis.");
  if (new Set(rows.map(r => r.mapping)).size > 1) notes.push("Rangi różnią się statusem efektów.");
  if (new Set(family.map(e => JSON.stringify([e.castTime, e.cooldown]))).size > 1)
    notes.push("W rodzinie zmienia się czas wykonania lub odnowienie.");
  if (new Set(family.map(e => JSON.stringify([...e.replaces].sort()))).size > 1)
    notes.push("W rodzinie zmienia się lista zastępowanych zdolności.");
  const differences = terminology.flatMap(([pattern, term]) => {
    const found = family.filter(e => pattern.test(e.description));
    return found.length && found.length < family.length ? [term + " (rangi " + found.map(e => e.grade).join(", ") + ")"] : [];
  });
  if (differences.length) notes.push("Różne pojęcia lub warunki w opisach: " + differences.join(", ") + ".");
  const values = family.map(e => e.description.match(/[+−-]?\d+/g)?.join(", ") ?? "—");
  if (new Set(values).size > 1)
    notes.push("Liczby w kolejności z oryginału · " + values.map((v, i) => `ranga ${grades[i]}: ${v}`).join(" / "));
  return notes;
}

export function buildReview(source: Source, sourceRevision: string): CatalogReview
{
  if (!/^[0-9a-f]{40}$/.test(sourceRevision)) throw new Error("Specify a full source revision");
  const { usage, warriors, warnings } = classify(source);
  const families = new Map<string, Entry[]>();
  const entries = [...source.entries].sort((a,b) =>
    catalogKinds.indexOf(a.kind) - catalogKinds.indexOf(b.kind) ||
    a.name.localeCompare(b.name, "pl") || a.grade - b.grade || a.id.localeCompare(b.id));
  for (const entry of entries)
  {
    const key = familyKey(entry);
    if (!families.has(key)) families.set(key, []);
    families.get(key)!.push(entry);
  }

  const rows: ReviewRow[] = [];
  for (const family of families.values())
  {
    const ranks: ReviewRow[] = family.map(entry => {
      const { id, kind, name, grade, description } = entry;
      const review = reviewDescription(entry);
      const mapping = inspectEffects(entry, review.effectNotes);
      if (entry.invalidRequirements)
        review.questions.push("Wymagania nie przeszły walidacji. Pominięto je przy ustalaniu powiązań tej rangi.");
      if (!description.trim()) review.questions.push("Brak opisu. Uzupełnij na podstawie reguły źródłowej.");
      if (digitTokens(description) !== digitTokens(review.proposal) || review.proposal.length > 1000)
      {
        review.proposal = description;
        review.changes = [];
        review.questions.push("Wstrzymano propozycję ze względu na zmianę liczb lub przekroczenie limitu znaków.");
      }
      return {
        id, kind, name, grade, description, ...review, ...usage.get(entry)!, mapping,
        complexRules: inspectComplexRules(kind, entry),
        ...(kind === "Perk" ? { perkAudit: auditPerkMechanics(name, grade) } : {}),
        familyNotes: [], effectsJson: JSON.stringify(entry.effects ?? null, null, 2),
        metadata: metadata(entry), source: kind + ".json · SHA-256 " + source.hashes[kind],
      };
    });
    const familyNotes = compareFamily(family, ranks);
    for (const rank of ranks) rank.familyNotes = familyNotes;
    rows.push(...ranks);
  }
  return {
    schemaVersion: 1, sourceRevision, createdAt: source.createdAt, manifestSha256: source.manifestSha256,
    characters: source.characters.length, warriors, warnings, rows,
  };
}
