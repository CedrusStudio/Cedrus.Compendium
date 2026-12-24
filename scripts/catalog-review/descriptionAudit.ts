import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { readCatalogManeuver } from "../catalog-local/maneuvers";
import type { CatalogData } from "./guardedPlan";

const models = ["Maneuver", "Spell", "Stance", "State", "Perk"] as const;
const header = /\((?:pełnorundowa|standardowa|(?:nad)?natychmiastowa)(?:, odnowienie \d+)?(?:, \d+ esencji)?\)/iu;
const metadata = /(?:odnowieni|raz na (?:całą )?walk|raz na \d+ rund|(?:nad|ponad)?natychmiastow[ay]|pełnorundow[ay]|akcj\p{L}* standardow[ay]|cena[: ]+\d)/iu;

/** Review hints, never a rewrite. A reference to another ability can be essential. */
export function auditDescriptions(data: CatalogData)
{
  return models.map(model => {
    const rows = data.get(model);
    if (!rows) throw new Error("Missing description audit collection.");
    const findings: { id: unknown; name: string; grade: unknown; flags: string[]; text: string }[] = [];
    let generic = 0, activeGeneric = 0, dedicated = 0, needsProfile = 0;
    for (const row of rows)
    {
      if (typeof row.description !== "string" || typeof row.name !== "string" || !row.name.trim())
        throw new Error("Invalid description audit input.");
      const text = row.description.normalize("NFC").trim().replace(/\s+/gu, " ");
      const lower = text.toLowerCase();
      const flags = [];
      if (header.test(text)) flags.push("generated-header");
      if (metadata.test(text)) flags.push("metadata-reference");
      if (lower.startsWith(row.name.toLowerCase())) flags.push("name-prefix");
      if (typeof row.castTime === "string" && lower.includes(row.castTime.toLowerCase())) flags.push("action-substring");
      if (typeof row.cooldown === "number" && row.cooldown === 0 && /raz na walkę/iu.test(text)) flags.push("once-per-fight");
      if (flags.length) findings.push({ id: row.id, name: row.name, grade: row.grade, flags, text });
      if (row.simulatable !== false && Array.isArray(row.effects) && row.effects.length) generic++;
      if (model === "Maneuver")
      {
        const { definition } = readCatalogManeuver(row);
        const active = duelManeuver(definition);
        if (active.simulatable !== false)
        {
          if (active.warrior) dedicated++;
          if (active.effects.length) activeGeneric++;
        }
        else if (definition.simulatable !== false && duelManeuver(definition, true).simulatable !== false) needsProfile++;
      }
    }
    const count = (flag: string) => findings.filter(entry => entry.flags.includes(flag)).length;
    return {
      model, rows: rows.length, generic,
      ...(model === "Maneuver" ? { activeGeneric, dedicated, needsProfile } : {}),
      headers: count("generated-header"), metadata: count("metadata-reference"),
      names: count("name-prefix"), action: count("action-substring"), once: count("once-per-fight"), findings,
    };
  });
}
