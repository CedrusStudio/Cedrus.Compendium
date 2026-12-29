import { z } from 'zod';

// Request-only provenance. A deleted import must never fall back to a nested create.
const ids = z.array(z.string().min(1)).max(10_000);
export const catalogImportsSchema = z.object({
  perks: ids, maneuvers: ids, spells: ids, stances: ids, states: ids,
}).partial();

export type CatalogImports = z.infer<typeof catalogImportsSchema>;
