import type { PrismaClient, Prisma } from "@prisma/client";
import { checkMembershipChange, type MembershipChange } from "./drafts";
import type { LinkData, LinkTransaction } from "./membership";

async function readGraph(tx: Prisma.TransactionClient): Promise<LinkData>
{
  const catalog = { id: true, name: true, grade: true, description: true, characterIds: true } as const;
  const named = { id: true, name: true, characterIds: true } as const;
  return new Map<string, Record<string, unknown>[]>([
    ["Character", await tx.character.findMany({ select: {
      id: true, name: true, perksIds: true, maneuversIds: true, stancesIds: true, statesIds: true,
      spellsIds: true, weaponsIds: true, powerSpecificationsIds: true, powers: true,
    } })],
    ["Maneuver", await tx.maneuver.findMany({ select: catalog })],
    ["Stance", await tx.stance.findMany({ select: catalog })],
    ["State", await tx.state.findMany({ select: catalog })],
    ["Perk", await tx.perk.findMany({ select: catalog })],
    ["Spell", await tx.spell.findMany({ select: catalog })],
    ["Weapon", await tx.weapon.findMany({ select: named })],
    ["PowerSpecification", await tx.powerSpecification.findMany({ select: named })],
  ]);
}

async function update(tx: Prisma.TransactionClient, change: MembershipChange, restoreOriginal: boolean)
{
  checkMembershipChange(change);
  const { model, id, before, after } = change;
  const patch = restoreOriginal ? before : after;
  const where = { id };
  const select = { id: true } as const;
  const data = Object.fromEntries(Object.entries(patch).map(([field, value]) => [field, { set: value as string[] }]));
  const args = { where, data, select };
  switch (model)
  {
    case "Character": await tx.character.update(args); break;
    case "Maneuver": await tx.maneuver.update(args); break;
    case "State": await tx.state.update(args); break;
    case "Stance": await tx.stance.update(args); break;
    case "Perk": await tx.perk.update(args); break;
    case "Spell": await tx.spell.update(args); break;
    case "Weapon": await tx.weapon.update(args); break;
    case "PowerSpecification": await tx.powerSpecification.update(args); break;
    default: throw new Error("Unrecognized assignment owner.");
  }
}

export function linkTransaction(prisma: PrismaClient): LinkTransaction
{
  return work => prisma.$transaction(tx => work({
    read: () => readGraph(tx), update: (change, restoreOriginal) => update(tx, change, restoreOriginal),
  }), { timeout: 45_000 });
}
