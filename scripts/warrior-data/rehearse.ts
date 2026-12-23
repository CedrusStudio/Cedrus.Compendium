import { copyFileSync, constants, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { canonicalJson, contentHash } from "@/domain/data-quality/dataChangeSet";
import { backupManifestFile } from "@/infrastructure/data-quality/backupSnapshot";
import { inspectWarriorExport, requireOutputOutsideSources } from "./export";
import { auditWarriorData } from "./audit";
import { buildWarriorDataProposal, projectWarriorData } from "./proposal";

function writeJson(file: string, value: unknown)
{
  writeFileSync(file, JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
}

export function rehearseWarriorData(input: string, out: string, history: string[] = [])
{
  requireOutputOutsideSources(out, [input, ...history]);
  const original = inspectWarriorExport(input);
  const characters = original.data.get("Character")!;
  const audit = auditWarriorData(
    { label: resolve(input), catalog: original },
    history.map(path => ({ label: resolve(path), catalog: inspectWarriorExport(path) })),
  );
  const { patch, inverse } = buildWarriorDataProposal(characters);
  const candidate = projectWarriorData(characters, patch);
  const rehearsal = join(out, "rehearsal");
  mkdirSync(out, { mode: 0o700 });
  mkdirSync(rehearsal, { mode: 0o700 });
  for (const { model } of original.manifest.collections)
  {
    const file = model + ".json";
    if (model === "Character") writeJson(join(rehearsal, file), candidate);
    else copyFileSync(join(input, file), join(rehearsal, file), constants.COPYFILE_EXCL);
  }
  copyFileSync(join(input, backupManifestFile), join(rehearsal, backupManifestFile), constants.COPYFILE_EXCL);

  const saved = inspectWarriorExport(rehearsal);
  const reread = inspectWarriorExport(input);
  if (canonicalJson(reread.hashes) !== canonicalJson(original.hashes)) throw new Error("The original export changed.");
  const changedCollections = Object.keys(saved.hashes).filter(model => saved.hashes[model] !== original.hashes[model]);
  if (changedCollections.length !== 1 || changedCollections[0] !== "Character")
    throw new Error("The saved candidate changed unexpected export files.");
  const restored = projectWarriorData(saved.data.get("Character")!, inverse);
  if (contentHash(restored) !== contentHash(characters)) throw new Error("Reversal did not restore the Character collection.");
  const receipt = {
    original: original.hashes,
    rehearsal: saved.hashes,
    changedCollections,
    changedCharacters: 1,
    manifestUnchanged: true,
    reversalChecked: true,
    databaseWrites: 0,
  };

  writeJson(join(out, "audit.json"), audit);
  writeJson(join(out, "patch.json"), patch);
  writeJson(join(out, "inverse.json"), inverse);
  writeJson(join(out, "complete.json"), receipt);
  return receipt;
}
