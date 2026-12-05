import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadScript, skillFile } from "./load";

interface Scan {
  tweakpaneMajor(pkg: unknown): number | null;
  detectFramework(pkg: unknown): string;
  findTunables(t: string): Array<{ name: string; value: number; line: number }>;
  hasGuard(t: string): boolean;
  scan(root: string): {
    major: number | null;
    framework: string;
    tunables: Array<{ file: string; name: string }>;
    panel: boolean;
    guard: boolean;
  };
  format(r: unknown, max?: number): string;
}
const load = () => loadScript<Scan>("visual-debug", "scripts/scan.mjs");

describe("visual-debug scan", () => {
  it("reads the Tweakpane major version", async () => {
    const s = await load();
    expect(s.tweakpaneMajor({ devDependencies: { tweakpane: "^4.0.3" } })).toBe(4);
    expect(s.tweakpaneMajor({ dependencies: { tweakpane: "3.1.10" } })).toBe(3);
    expect(s.tweakpaneMajor({ dependencies: {} })).toBeNull();
  });

  it("detects the framework", async () => {
    const s = await load();
    expect(s.detectFramework({ dependencies: { next: "15", react: "19" } })).toBe("next");
    expect(s.detectFramework({})).toBe("plain");
  });

  it("finds constants only in visual code", async () => {
    const s = await load();
    const visual =
      "const SPEED = 2.5;\nconst PORT = 80;\nrequestAnimationFrame(loop);\nconst title = 'x';";
    expect(s.findTunables(visual).map((t) => t.name)).toEqual(["SPEED"]);
    expect(s.findTunables("const SPEED = 2.5;")).toEqual([]);
  });

  it("recognises dev-only guards", async () => {
    const s = await load();
    expect(s.hasGuard("if (import.meta.env.DEV) {}")).toBe(true);
    expect(s.hasGuard('if (process.env.NODE_ENV !== "production") {}')).toBe(true);
    expect(s.hasGuard("new Pane()")).toBe(false);
  });

  it("scans a project folder and caps the output", async () => {
    const s = await load();
    const dir = await mkdtemp(path.join(os.tmpdir(), "vd-"));
    await mkdir(path.join(dir, "src"));
    await mkdir(path.join(dir, "node_modules"));
    await writeFile(
      path.join(dir, "package.json"),
      JSON.stringify({ devDependencies: { tweakpane: "^4.0.0" } }),
    );
    const many = Array.from({ length: 80 }, (_, i) => `const K${i} = ${i};`).join("\n");
    await writeFile(path.join(dir, "src", "scene.ts"), `requestAnimationFrame(f);\n${many}\n`);
    await writeFile(
      path.join(dir, "node_modules", "x.js"),
      "requestAnimationFrame(f);\nconst IGN = 1;",
    );
    const r = s.scan(dir);
    expect(r.major).toBe(4);
    expect(r.tunables).toHaveLength(80);
    expect(r.tunables.every((t) => t.file === "src/scene.ts")).toBe(true);
    expect(s.format(r).split("\n").length).toBeLessThanOrEqual(40);
  });

  it("runs through a symlinked folder", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vd-"));
    await writeFile(path.join(dir, "package.json"), "{}");
    const link = path.join(dir, "linked.mjs");
    await symlink(skillFile("visual-debug", "scripts/scan.mjs"), link);
    const out = spawnSync(process.execPath, [link, dir], { encoding: "utf8" });
    expect(out.stdout).toContain("Tweakpane: none");
  });
});
