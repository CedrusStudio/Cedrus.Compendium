import { contentHash, isDescriptionOnlyPatch, type DataChangeRow } from "@/domain/data-quality/dataChangeSet";
import type { NamedBatch } from "./guardedPlan";

// SHA-256 of [collection, id] for each M5 qualification hold carried into M6.
const deferredTargets = new Set([
  "0275e79f28cb6473622050a5ffa06563351f4466d92b12da857b95aaa99b5393",
  "185c0757fc2657ebeed3390ee1fccf935ea0510b21c6942c8f4ed9a9879dbfb4",
  "1a8bfde9ed9ba414f80b4193aac9578794680b092dda61bc1d3be1212697738f",
  "543b2a9916e025852a48faa95ef46eeab962dfea90bbbcf280d8e95724a7ea91",
  "6664c93903fd04578cb57028792186121364057afb9f28ae3034467e3f9cfc59",
  "780447046771b8e1955f60a629b4735a2546613b451052c6168c23ecdf9bec06",
  "7ce3490deb617c37bef46038349e64103ea224357145c832b31f3b30e7fd49cb",
  "98bcc3c83ea1a7e3a588e8ae6102070f4b88f69092903321a2508451fa05fd14",
  "9da620e9eb3b5b98db4fda9573ee196884486233c58bff8a96b2a505117b8a76",
  "b66dc7395cb2442236643f4b66a33d42c14955fefbb50c638457ffcd1eb2925c",
  "b8aeb6d0f3d6f5ff8807a589da193532a2abd6491678a632883592d71c918edc",
  "c7303aa92ac7a2acbc43e944a93e5d0fd584b6d6e600045535af85573fffd745",
  "d49464210f9ec27a5ce9a7a44b087b90d595d29d944559705fef0881ca83236b",
  "d698b9f273269ce8e6da0f6d2dec9e55021a79a200bb9522e8dfafe2a55be6e2",
  "dd668c44c6f7ce3b24821e6c6c8b7296e82b0685d1e0794a5b4b74b3baf5cadd",
  "e8d30cb180e67eae45e2e4db495648f629ff8c275f623f56a6eb2b5a1abbeb4b",
  "f1e41177f3674d86644199381363b7a756e77bdef71f18c4aee0485b6a994abf",
  "fbed628fc1f603b7fd4920f7e8aceb54d5838f9402430dfc6db0d81af69ede7c",
  "ff02cec62d35732a7d540c2a50e46ebb1f61b4c3e0b86826851d6941328cae08",
]);

// Stable across repackaging and changes to the draft's technical revision.
const reviewedRows = "0bcafee3781d5c24a4a0f31eb90b1c6070a7522cd79042058702e70a784de4f2";

export function isDeferredManeuver(id: string)
{
  return deferredTargets.has(contentHash(["Maneuver", id]));
}

export function m7EditorialExclusions(batches: readonly NamedBatch[]): ReadonlySet<string>
{
  const matched = new Map<string, DataChangeRow>();
  for (const { batch } of batches)
  {
    for (const row of batch.rows)
    {
      const pin = contentHash([row.collection, row.id]);
      if (!deferredTargets.has(pin)) continue;
      if (matched.has(pin) || row.collection !== "Maneuver" || row.changeKind !== "editorial" ||
          !isDescriptionOnlyPatch(row.proposed) || row.proposed.description === row.before.description ||
          row.review.content.decision !== "pending" || row.review.application.decision !== "pending" ||
          contentHash({ content: row.before, context: row.context }) !== row.expectedHash)
        throw new Error("Invalid or repeated M7 deferred editorial row.");
      matched.set(pin, row);
    }
  }

  if (matched.size !== 19) throw new Error("M7 deferred editorial inventory changed.");
  const inputs = [...matched.keys()].sort().map(pin => {
    const row = matched.get(pin)!;
    return [pin, row.expectedHash, row.identityAssertions, row.proposed];
  });
  if (contentHash(inputs) !== reviewedRows) throw new Error("M7 deferred editorial snapshots changed.");

  return new Set([...matched.values()].map(row => row.collection + "/" + row.id));
}
