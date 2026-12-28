import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { venomFangCooldown, venomFangCorrections, venomFangDescription } from "@/domain/data-quality/venomFangChange";
import type { Change } from "../catalog-local/drafts";
import type { NamedBatch } from "./guardedPlan";

// Owner wording supplement. Each target is the hash of [collection, id].
const wording = new Map([
  ["16cd454c5a589019ba376a3c6d612107c9f91d4a4b8aaeea4420664ec467110b",
    "Możesz powtórzyć cały atak. Od wyniku powtórzonego ataku odejmij 2 pkt obrażeń za każdą kość broni i obrażeń."],
  ["67ae9262872ea64562bf1b2ca70858322420528b4355c6f687896c173c577fe2",
    "Dodaj 1 pkt obrażeń za każdą rzuconą kość broni i obrażeń, także widmową i dodatkową. Następnie odejmij 1 pkt od łącznych obrażeń ciosu."],
  ["40af02897825cd2521faeaa471f00cc197d4052abc8eb9a70527858b9f380f1d",
    "Gdy walczysz z wyższego terenu niż przeciwnik, zadajesz mu o 1 pkt obrażeń więcej za każdą kość broni i obrażeń."],
  ["b2d607407f8027745db524430c3273a7ff7f10de7484cfcd3e18c381bb444f69",
    "Gdy walczysz z wyższego terenu niż przeciwnik, zadajesz mu o 1 pkt obrażeń więcej na atak."],
  ["8c7c8b9585a1d2aaf32080d449732b65a24ea97cbe1832c592b84a483991ac0b",
    "Gdy walczysz z wyższego terenu niż przeciwnik, zadajesz mu o 2 pkt obrażeń więcej na atak."],
]);

/** Extend the verified M7 batches. The resulting candidate is pinned again by scopeCandidate. */
export function m8ContentChanges(batches: readonly NamedBatch[]): Change[]
{
  const targets = new Set<string>();
  const changes = batches.flatMap(({ batch }) => batch.rows.map(row => {
    const target = contentHash([row.collection, row.id]);
    const fang = venomFangCorrections.find(item => item.target === target);
    const description = fang ? venomFangDescription(fang.grade) : wording.get(target);
    if (description === undefined) return { model: row.collection, id: row.id, patch: row.proposed };
    if (targets.has(target) || typeof row.proposed.description !== "string")
      throw new Error("Missing or repeated M8 wording source.");
    targets.add(target);
    return {
      model: row.collection, id: row.id,
      patch: { ...row.proposed, description, ...(fang && { cooldown: venomFangCooldown }) },
    };
  }));
  if (targets.size !== wording.size + venomFangCorrections.length)
    throw new Error("Incomplete M8 wording supplement.");
  return changes;
}
