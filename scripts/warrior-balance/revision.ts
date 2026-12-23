import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function revision()
{
  const cwd = fileURLToPath(new URL("../../", import.meta.url));
  const git = (...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true }).trim();
  if (git("status", "--porcelain", "--untracked-files=all", "--", "scripts", "src", "package.json", "package-lock.json"))
    throw new Error("Run the study from a committed source tree.");
  return git("rev-parse", "HEAD");
}
