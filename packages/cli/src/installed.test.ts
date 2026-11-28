import type { RegistryIndex } from "@agentsaisle/registry-schema";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lockfilePath, targetDir } from "./agents.js";
import { isInstalled } from "./install.js";
import { writeLockfile } from "./lockfile.js";
import { tmpDir } from "./test-utils.js";

const SHA1 = "a".repeat(40);
const SHA2 = "b".repeat(40);

const index = {
  skills: [
    { name: "chain", latest: "1.0.0", versions: [{ version: "1.0.0", sha: SHA1 }] },
    { name: "moved", latest: "1.1.0", versions: [{ version: "1.1.0", sha: SHA2 }] },
  ],
} as unknown as RegistryIndex;

async function setup(entries: Record<string, { version: string; sha: string }>, folders: string[]) {
  const cwd = await tmpDir();
  const ctx = { agent: "claude-code" as const, global: false, cwd };
  const opts = { agent: ctx.agent, global: false, cwd };
  for (const f of folders) {
    await mkdir(targetDir(f, opts), { recursive: true });
    await writeFile(path.join(targetDir(f, opts), "SKILL.md"), "---\nname: x\n---\n");
  }
  const skills = Object.fromEntries(
    Object.entries(entries).map(([name, e]) => [
      name,
      { name, ...e, repo: "o/r", path: name, installedAt: "2026-01-01T00:00:00.000Z" },
    ]),
  );
  await writeLockfile(lockfilePath(opts), { lockfileVersion: 1, skills });
  return ctx;
}

describe("isInstalled", () => {
  it("is true only for the same version and commit with the folder still there", async () => {
    const ctx = await setup({ chain: { version: "1.0.0", sha: SHA1 } }, ["chain"]);
    expect(await isInstalled("chain", index, ctx)).toBe(true);
  });
  it("is false when the version changed, the folder is gone, or it was never installed", async () => {
    const old = await setup({ moved: { version: "1.0.0", sha: SHA1 } }, ["moved"]);
    expect(await isInstalled("moved", index, old)).toBe(false);
    const gone = await setup({ chain: { version: "1.0.0", sha: SHA1 } }, []);
    expect(await isInstalled("chain", index, gone)).toBe(false);
    const none = await setup({}, []);
    expect(await isInstalled("chain", index, none)).toBe(false);
  });
  it("is false for unknown names and direct GitHub installs", async () => {
    const ctx = await setup({}, []);
    expect(await isInstalled("nope", index, ctx)).toBe(false);
    expect(await isInstalled("owner/repo", index, ctx)).toBe(false);
  });
});
