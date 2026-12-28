import type { PrismaClient } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { prismaContentDatabase } from "../prismaContentDatabase";

it("routes guarded physical reads and writes through the same transaction", async () =>
{
  const delegate = () => ({
    findUnique: vi.fn(async () => ({ id: "synthetic" })),
    aggregateRaw: vi.fn(async () => [{ physical: { pending: [], nodes: [
      { path: ["effects"], kind: "array", scalar: null },
      { path: ["simulatable"], kind: "missing", scalar: null },
      { path: ["unsupportedReason"], kind: "null", scalar: null },
    ] } }]),
  });
  const tx = { maneuver: delegate(), stance: delegate(), state: delegate(), $runCommandRaw: vi.fn(async () => ({ ok: 1, n: 1 })) };
  const transaction = vi.fn(async (work: (client: typeof tx) => Promise<unknown>, options: { timeout: number }) =>
  {
    expect(options).toEqual({ timeout: 10_000 });
    return work(tx);
  });
  const database = prismaContentDatabase({ $transaction: transaction } as unknown as PrismaClient);
  await database.transaction(async store =>
  {
    for (const collection of ["Maneuver", "Stance", "State"] as const)
    {
      await store.read(collection, "synthetic");
      const fields = await store.readFields(collection, "synthetic", ["effects", "simulatable", "unsupportedReason"]);
      expect(fields).toEqual([
        { key: "effects", value: ["array", []] },
        { key: "simulatable", value: ["missing"] },
        { key: "unsupportedReason", value: ["null"] },
      ]);
      await store.write(collection, "synthetic", fields);
    }
  });
  expect(transaction).toHaveBeenCalledOnce();
  for (const model of [tx.maneuver, tx.stance, tx.state])
  {
    expect(model.findUnique).toHaveBeenCalledWith({ where: { id: "synthetic" } });
    expect(model.aggregateRaw).toHaveBeenCalledWith({ pipeline: [{ $match: { _id: "synthetic" } }, expect.any(Object)] });
  }
  expect(tx.$runCommandRaw.mock.calls).toEqual(["maneuvers", "stances", "states"].map(update => [{
    update, updates: [{
      q: { _id: "synthetic" }, multi: false, upsert: false,
      u: [{ $set: { effects: [], unsupportedReason: { $literal: null } } }, { $unset: ["simulatable"] }],
    }],
  }]));
});

it("propagates a transaction write conflict without automatic retries", async () =>
{
  const failure = { code: "P2034" };
  const transaction = vi.fn().mockRejectedValue(failure);
  const database = prismaContentDatabase({ $transaction: transaction } as unknown as PrismaClient);
  await expect(database.transaction(async () => undefined)).rejects.toBe(failure);
  expect(transaction).toHaveBeenCalledOnce();
});

it("routes Perk reads and accepts only literal description writes", async () =>
{
  const tx = {
    perk: { findUnique: vi.fn(async () => ({ id: "synthetic" })) },
    $runCommandRaw: vi.fn(async () => ({ ok: 1, n: 1 })),
  };
  const transaction = async (work: (client: typeof tx) => Promise<unknown>) => work(tx);
  const database = prismaContentDatabase({ $transaction: transaction } as unknown as PrismaClient);
  await database.transaction(async store =>
  {
    await store.read("Perk", "synthetic");
    await store.write("Perk", "synthetic", [{ key: "description", value: ["string", "$Editorial"] }]);
    await expect(store.write("Perk", "synthetic", [{ key: "effects", value: ["null"] }])).rejects.toThrow("description-only");
    await expect(store.write("Stance", "synthetic", [{ key: "cooldown", value: ["int", "4"] }])).rejects.toThrow("Only maneuvers");
  });
  expect(tx.perk.findUnique).toHaveBeenCalledWith({ where: { id: "synthetic" } });
  expect(tx.$runCommandRaw).toHaveBeenCalledExactlyOnceWith({
    update: "perks", updates: [{
      q: { _id: "synthetic" }, multi: false, upsert: false,
      u: [{ $set: { description: { $literal: "$Editorial" } } }],
    }],
  });
});
