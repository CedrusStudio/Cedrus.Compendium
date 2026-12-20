import { z } from 'zod';
import { powerSchema } from './combat/powerSchema';
import { compendiumMembershipKinds, membershipKinds } from '@/domain/characters/characterMembership';

export const membershipKindSchema = z.enum(membershipKinds);
export const membershipParamsSchema = z.object({
  id: z.string().trim().min(1).max(200),
  kind: z.enum(compendiumMembershipKinds),
  entityId: z.string().trim().min(1).max(200),
}).strict();
export const characterMembershipSchema = z.object({ present: z.boolean() }).strict();

const ids = z.array(z.string().min(1)).max(10_000);
const powerMembershipSchema = z.strictObject({
  id: z.string(), name: z.string(), type: z.string(), level: z.number(), bonus: z.number(),
  essence: z.number(), description: z.string().nullable(), powerSpecificationId: z.string(),
  spellsIds: ids,
});
const powerMembershipList = z.array(powerMembershipSchema).max(10_000);

export const characterPowerCommandSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('create'),
    power: powerSchema.omit({ id: true, spells: true }).strict(),
    expectedPowers: powerMembershipList,
  }),
  z.strictObject({ action: z.literal('remove'), expectedPowers: powerMembershipList }),
]);
export type CharacterPowerCommand = z.infer<typeof characterPowerCommandSchema>;

export const characterPowerSpellCommandSchema = z.strictObject({
  present: z.boolean(),
  expectedMembership: z.strictObject({ powers: powerMembershipList, spellsIds: ids, powerSpecificationsIds: ids }),
});
export type CharacterPowerSpellCommand = z.infer<typeof characterPowerSpellCommandSchema>;
export const equipmentMembershipSchema = z.object({
  weaponsIds: ids, armorsIds: ids, shieldsIds: ids, inventoryIds: ids, mountsIds: ids,
}, { error: 'Brak lub nieprawidłowa migawka ekwipunku. Odśwież postać przed zapisem.' }).strict();
export const equipmentMembershipCommandSchema = characterMembershipSchema.extend({ expectedIds: ids });

const raceId = z.string().trim().min(1).max(200).nullable();
export const characterRaceSchema = z.strictObject({ raceId, expectedRaceId: raceId });
export const detailsMembershipSchema = z.object({ perksIds: ids, raceId }).strict();
export const combatMembershipSchema = z.object({
  maneuversIds: ids, stancesIds: ids, statesIds: ids,
  spellsIds: ids, powerSpecificationsIds: ids, powers: powerMembershipList,
}).strict();
export type DetailsMembership = z.infer<typeof detailsMembershipSchema>;
export type CombatMembership = z.infer<typeof combatMembershipSchema>;
