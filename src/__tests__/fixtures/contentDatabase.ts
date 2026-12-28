import type { ContentDatabase, ContentStore, PhysicalJournal } from "@/application/data-quality/dataChangeService";
import { physicalFromJson, physicalToJson } from "@/application/data-quality/physicalContent";
import type { ContentCollection } from "@/domain/data-quality/dataChangeSet";
import { z } from "zod";
import { reviewRecords } from "./dataChangeSet";

export function memoryPhysicalJournal(): PhysicalJournal
{
  let value: unknown;
  return {
    load: () => structuredClone(value),
    save(evidence) { value = structuredClone(evidence); },
  };
}

/** Models transaction rollback only. Real MongoDB race acceptance is separate. */
export function memoryContentDatabase(initial = reviewRecords(), collection: ContentCollection = "Maneuver")
{
  const records = new Map(initial.map(record => [`${collection}/${record.id}`, structuredClone(record)]));
  const writes: { key: string; patch: unknown }[] = [];
  let transactions = 0;
  let failAtWrite = 0;
  const database: ContentDatabase = {
    async transaction(work)
    {
      transactions++;
      const pending = structuredClone(records);
      const changes: typeof writes = [];
      const store: ContentStore = {
        async read(collection, id) { return structuredClone(pending.get(`${collection}/${id}`) ?? null); },
        async readFields(collection, id, fields)
        {
          const record = pending.get(`${collection}/${id}`)!;
          return fields.map(key => ({ key, value: Object.hasOwn(record, key) ? physicalFromJson(z.json().parse(record[key])) : ["missing"] }));
        },
        async write(collection, id, fields)
        {
          if (failAtWrite === changes.length + 1) throw new Error("Synthetic failure");
          const key = `${collection}/${id}`;
          const record = pending.get(key)!;
          const patch = Object.fromEntries(fields.filter(field => field.value[0] !== "missing").map(field => [field.key, physicalToJson(field.value)]));
          Object.assign(record, patch);
          for (const field of fields) if (field.value[0] === "missing") delete record[field.key];
          changes.push({ key, patch });
        },
      };
      const result = await work(store);
      records.clear();
      pending.forEach((value, key) => records.set(key, value));
      writes.push(...changes);
      return result;
    },
  };
  return { records, writes, database, journal: memoryPhysicalJournal(), get transactions() { return transactions; }, failWrite(number: number) { failAtWrite = number; } };
}
