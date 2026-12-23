import { membershipKinds, type DuelMembership } from '@/domain/characters/characterMembership';

type LoadedRow = { id: string; characterIds?: unknown };

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === 'string');
}

function isLoadedRow(value: unknown): value is LoadedRow {
  return !!value && typeof value === 'object' && 'id' in value && typeof value.id === 'string';
}

/** Derive counts from the authorized projection before stripping inverse membership IDs. */
export function summarizeDuelMembership(
  character: Record<string, unknown>,
): DuelMembership | undefined {
  const summary: DuelMembership = {};
  for (const kind of membershipKinds) {
    const directIds = character[`${kind}Ids`];
    const rows = character[kind];
    if (!isIdList(directIds) || !Array.isArray(rows) || !rows.every(isLoadedRow)) continue;

    const direct = new Set(directIds);
    const loaded = new Map(rows.map(row => [row.id, row]));
    const counts = {
      resolved: 0,
      unresolved: 0,
      duplicates: directIds.length - direct.size,
      reverseChecked: 0,
      directWithoutReverse: 0,
      outsideDirect: 0,
    };
    for (const id of direct) {
      const row = loaded.get(id);
      if (!row) continue;
      counts.resolved++;
      if (typeof character.id === 'string' && isIdList(row.characterIds)) {
        counts.reverseChecked++;
        if (!row.characterIds.includes(character.id)) counts.directWithoutReverse++;
      }
    }
    counts.unresolved = direct.size - counts.resolved;
    counts.outsideDirect = loaded.size - counts.resolved;
    summary[kind] = counts;
  }
  return Object.keys(summary).length > 0 ? summary : undefined;
}
