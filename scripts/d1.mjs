// Runs SQL against the remote D1 database via wrangler, passing it in a temp file
// (Windows shells mangle long --command arguments).
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function d1(sql, { json = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "d1-"));
  const file = join(dir, "q.sql");
  writeFileSync(file, sql, "utf8");
  try {
    const args = ["wrangler", "d1", "execute", "recruiter_agent", "--remote", "--yes", `--file=${file}`];
    if (json) args.push("--json");
    return execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", args,
      { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], shell: process.platform === "win32" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
