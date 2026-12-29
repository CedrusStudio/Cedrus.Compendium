import 'server-only';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { profileGroups } from '@/domain/characters/profileLinks';
import { characterTransactionOptions } from '../characters/characterTransactionOptions';

export type CatalogKind = 'maneuver' | 'perk' | 'stance' | 'state' | 'spell';

function references(kind: CatalogKind, id: string): Prisma.CharacterWhereInput
{
  switch (kind) {
    case 'perk': return { perksIds: { has: id } };
    case 'maneuver': return { maneuversIds: { has: id } };
    case 'stance':
    case 'state': return { OR: [
      kind === 'stance' ? { stancesIds: { has: id } } : { statesIds: { has: id } },
      ...profileGroups.map(group => ({ [group]: { some: { linkedEntityId: id } } })),
    ] };
    case 'spell': return { OR: [
      { spellsIds: { has: id } }, { powers: { some: { spellsIds: { has: id } } } },
    ] };
  }
}

/** A missing reverse link is not evidence that a rank is unused. Include private cards. */
export function deleteCatalogEntry(kind: CatalogKind, id: string)
{
  return prisma.$transaction(async tx => {
    const where = { id };
    const args = { where, select: { characterIds: true } } as const;
    const entries = {
      perk: () => tx.perk.findUnique(args),
      maneuver: () => tx.maneuver.findUnique(args),
      stance: () => tx.stance.findUnique(args),
      state: () => tx.state.findUnique(args),
      spell: () => tx.spell.findUnique(args),
    };
    const entry = await entries[kind]();
    if (!entry) return 'missing';
    if (entry.characterIds.length || await tx.character.findFirst({ where: references(kind, id), select: { id: true } }))
      return 'in-use';
    switch (kind) {
      case 'perk': await tx.perk.delete({ where }); break;
      case 'maneuver': await tx.maneuver.delete({ where }); break;
      case 'stance': await tx.stance.delete({ where }); break;
      case 'state': await tx.state.delete({ where }); break;
      case 'spell': await tx.spell.delete({ where }); break;
    }
    return 'deleted';
  }, characterTransactionOptions);
}
