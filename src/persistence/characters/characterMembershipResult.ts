import type { CompendiumMembershipKind, MembershipResult } from '@/domain/characters/characterMembership';
import type { CharacterWithRelations } from '@/persistence/mappings/characterMapping';

type MembershipRows = {
  [K in CompendiumMembershipKind]: Omit<CharacterWithRelations[K][number], 'characterIds'>[];
};
export type MembershipPatch = Partial<MembershipRows & Pick<CharacterWithRelations, `${CompendiumMembershipKind}Ids`>>;
export type MembershipWriteResult = MembershipResult & { characterPatch?: MembershipPatch };

/** Only merge the confirmed category. Other sections retain their original snapshots. */
export function applyMembershipResult(character: CharacterWithRelations, result: MembershipWriteResult): CharacterWithRelations | undefined {
  if (character.id !== result.characterId) return undefined;
  const entries = result.characterPatch?.[result.kind];
  const ids = result.characterPatch?.[`${result.kind}Ids`];
  if (!entries || !ids) return undefined;
  const rows = entries.map(entry => ({ ...entry, characterIds: [result.characterId] }));
  return { ...character, [result.kind]: rows, [`${result.kind}Ids`]: ids };
}
