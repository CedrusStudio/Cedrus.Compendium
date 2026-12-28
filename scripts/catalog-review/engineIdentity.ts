import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { digest, readBytes, sha256 } from "./readMigration";

const repository = () => fileURLToPath(new URL("../../", import.meta.url));

export const codeIdentitySchema = z.object({
  revision: z.string().regex(/^[a-f0-9]{40}$/u),
  sourceHash: digest,
  dirty: z.boolean(),
  node: z.string(),
});

export function git(...args: string[])
{
  return execFileSync("git", args, { cwd: repository(), windowsHide: true, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
}

/** A draft can be rehearsed before commit. Bind evidence to current code bytes as well as HEAD. */
export function codeIdentity()
{
  const repo = repository();
  const scope = ["src", "scripts", "package.json", "package-lock.json", "prisma/schema.prisma"];
  const files = git("ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...scope).split("\0").filter(Boolean);
  return {
    revision: codeIdentitySchema.shape.revision.parse(git("rev-parse", "HEAD").trim()),
    sourceHash: contentHash([...new Set(files)].sort().map(file => {
      const path = join(repo, file);
      return [file, lstatSync(path, { throwIfNoEntry: false })?.isFile() ? sha256(readBytes(path)) : null];
    })),
    dirty: git("status", "--porcelain", "--untracked-files=all").length > 0,
    node: process.version,
  };
}
