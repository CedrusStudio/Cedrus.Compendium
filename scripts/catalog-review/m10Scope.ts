import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { inspect, project } from "../catalog-local/rehearse";
import { applyJournal, draftBatches, sameCatalog, type CatalogData } from "./guardedPlan";
import { m10Membership } from "./m10Links";
import { m10Editorial } from "./m10Wording";

const m9Close = "60c9e964bc3c9432d6e4e5ed98191041b146b2882ebb2baf2443ee6813eb5148";

// The complete local proposal, including preserved fields. This is not an approval.
const m10Target = "6d0c7614e354cacb48f59461858d4f6ed1fd8979a5e89d8afb7a433e54d1290c";

export function catalogDigest(data: CatalogData)
{
  return contentHash(Object.fromEntries([...data].map(([model, records]) =>
    [model, records.toSorted((a, b) => a.id === b.id ? 0 : String(a.id) < String(b.id) ? -1 : 1)])));
}

export function m10Candidate(directory: string, revision: string)
{
  const { data, manifest, hashes } = inspect(directory);
  if (catalogDigest(data) !== m9Close) throw new Error("Export differs from M9 close. Review drift first.");
  const original = structuredClone(data);
  const links = m10Membership(directory);
  const changes = m10Editorial(data);
  const source = { exportCreatedAt: manifest.createdAt, sourceRevision: "4f6aeaa1c79a7c659b5c05a8191e16cd6c42ed1e" };
  const batches = draftBatches(data, changes, source, revision, "catalog-m10");
  applyJournal(data, links.plan.rows, "forward");
  const journal = [...links.plan.rows, ...project(data, changes)];
  const target = catalogDigest(data);
  if (target !== m10Target || batches.length !== 1 || batches[0].rows !== 19)
    throw new Error("Unexpected M10 target or batch size.");
  applyJournal(data, journal, "backward");
  sameCatalog(data, original);
  if (contentHash(hashes) !== contentHash(inspect(directory).hashes))
    throw new Error("Export changed while planning.");
  return { links, batches, journal, target, hashes };
}
