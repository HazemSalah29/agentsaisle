import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadScript, skillFile } from "./load";

const SKILL = "design-motion-ui";

interface Finding {
  rule: string;
  file: string;
  line: number;
  note: string;
}
interface Lib {
  PERSONALITIES: Record<
    string,
    {
      dur: Record<string, number>;
      ease: Record<string, string>;
      stagger: number;
      maxStagger: number;
      travel: number;
    }
  >;
  renderTokens(name: string, format?: string): string;
  lintText(file: string, text: string): Finding[];
  lintProject(files: { file: string; text: string }[]): Finding[];
  formatFindings(f: Finding[], cap?: number): string[];
}
interface FrameLib {
  frameTimes(d: number, fps: number): number[];
  parseArgs(a: string[]): { fps: number };
}
const lib = () => loadScript<Lib>(SKILL, "scripts/_motion.mjs");
const rules = (f: Finding[]) => f.map((x) => x.rule);

describe("personalities and tokens", () => {
  it("keep durations ascending and entrances slower than exits are not required, but ordered", async () => {
    const { PERSONALITIES } = await lib();
    for (const p of Object.values(PERSONALITIES)) {
      const d = Object.values(p.dur);
      expect([...d].sort((a, b) => a - b)).toEqual(d);
      expect(p.stagger * 8).toBeGreaterThan(0);
      expect(p.maxStagger).toBeGreaterThanOrEqual(p.stagger * 4);
    }
  });
  it("renders css with a reduced-motion block", async () => {
    const { renderTokens } = await lib();
    const css = renderTokens("calm", "css");
    expect(css).toContain("--motion-duration-base: 240ms;");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("--motion-stagger: 0ms;");
  });
  it("renders json and tailwind", async () => {
    const { renderTokens } = await lib();
    expect(JSON.parse(renderTokens("snappy", "json")).dur.base).toBe(180);
    expect(renderTokens("premium", "tailwind")).toContain('base: "400ms"');
  });
  it("rejects an unknown personality or format", async () => {
    const { renderTokens } = await lib();
    expect(() => renderTokens("wild")).toThrow(/unknown personality/);
    expect(() => renderTokens("calm", "xml")).toThrow(/unknown format/);
  });
});

describe("motion lint", () => {
  it("flags a long non-looping duration but not a loop", async () => {
    const { lintText } = await lib();
    expect(rules(lintText("a.css", ".a { transition: opacity 2s ease-out; }"))).toContain("MU01");
    expect(lintText("a.css", ".s { animation: spin 3s linear infinite; }")).toEqual([]);
    expect(rules(lintText("a.tsx", "transition={{ duration: 2 }}"))).toContain("MU01");
    expect(lintText("a.tsx", "transition={{ duration: 0.3 }}")).toEqual([]);
  });
  it("flags transition all, linear and layout properties", async () => {
    const { lintText } = await lib();
    expect(rules(lintText("a.css", ".a { transition: all 200ms ease-out; }"))).toContain("MU02");
    expect(rules(lintText("a.tsx", 'className="transition-all"'))).toContain("MU02");
    expect(rules(lintText("a.css", ".a { transition: opacity 200ms linear; }"))).toContain("MU03");
    expect(rules(lintText("a.css", ".a { transition: width 200ms ease-out; }"))).toContain("MU04");
    expect(
      lintText("a.css", ".a { transition: transform 200ms ease-out, opacity 200ms; }"),
    ).toEqual([]);
  });
  it("flags a big stagger step", async () => {
    const { lintText } = await lib();
    expect(rules(lintText("a.css", "animation-delay: calc(var(--i) * 300ms);"))).toContain("MU06");
    expect(rules(lintText("a.ts", "staggerChildren: 0.3"))).toContain("MU06");
    expect(lintText("a.css", "animation-delay: calc(var(--i) * 50ms);")).toEqual([]);
  });
  it("needs reduced-motion handling once, project-wide", async () => {
    const { lintProject } = await lib();
    const css = ".a { transition: opacity 200ms ease-out; }";
    expect(rules(lintProject([{ file: "a.css", text: css }]))).toEqual(["MU05"]);
    const ok = "@media (prefers-reduced-motion: reduce) { .a { transition: none; } }";
    expect(
      lintProject([
        { file: "a.css", text: css },
        { file: "b.css", text: ok },
      ]),
    ).toEqual([]);
    expect(lintProject([{ file: "a.css", text: ".a { color: red; }" }])).toEqual([]);
  });
  it("caps output at 40 lines", async () => {
    const { formatFindings } = await lib();
    const many = Array.from({ length: 100 }, (_, i) => ({
      rule: "MU02",
      file: "a.css",
      line: i,
      note: "x",
    }));
    expect(formatFindings(many).length).toBeLessThanOrEqual(40);
    expect(formatFindings([])).toEqual(["motion-lint: clean"]);
  });
});

describe("scripts as processes", () => {
  const run = (script: string, args: string[]) =>
    spawnSync("node", [skillFile(SKILL, `scripts/${script}`), ...args], { encoding: "utf8" });

  it("lint exits 1 on findings, 0 when clean, 2 on a bad path", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "mui-"));
    writeFileSync(path.join(dir, "a.css"), ".a { transition: all 3s linear; }\n");
    expect(run("motion-lint.mjs", [dir]).status).toBe(1);
    const clean = mkdtempSync(path.join(os.tmpdir(), "mui-"));
    writeFileSync(path.join(clean, "a.css"), ".a { color: red; }\n");
    expect(run("motion-lint.mjs", [clean]).status).toBe(0);
    expect(run("motion-lint.mjs", [path.join(dir, "missing")]).status).toBe(2);
  });
  it("lint ignores node_modules and symlinks", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "mui-"));
    mkdirSync(path.join(dir, "node_modules"));
    writeFileSync(path.join(dir, "node_modules", "x.css"), ".a { transition: all 3s; }\n");
    expect(run("motion-lint.mjs", [dir]).status).toBe(0);
  });
  it("tokens print by default and refuse to overwrite", () => {
    expect(run("motion-tokens.mjs", ["--personality", "calm"]).stdout).toContain(
      "--motion-ease-enter",
    );
    const dir = mkdtempSync(path.join(os.tmpdir(), "mui-"));
    const file = path.join(dir, "m.css");
    expect(run("motion-tokens.mjs", ["--write", file]).status).toBe(0);
    expect(run("motion-tokens.mjs", ["--write", file]).status).toBe(2);
    expect(run("motion-tokens.mjs", ["--write", file, "--force"]).status).toBe(0);
    expect(readFileSync(file, "utf8")).toContain(":root");
  });
  it("still runs through a symlinked folder (regression)", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "mui-"));
    const link = path.join(dir, "linked");
    symlinkSync(skillFile(SKILL, "scripts"), link);
    const r = spawnSync("node", [path.join(link, "motion-tokens.mjs"), "--list"], {
      encoding: "utf8",
    });
    expect(r.stdout).toContain("calm:");
  });
});

describe("render-demo helpers", () => {
  it("computes frame times and validates fps", async () => {
    const m = await loadScript<FrameLib>(SKILL, "scripts/render-demo.mjs");
    expect(m.frameTimes(1000, 4)).toEqual([0, 250, 500, 750]);
    expect(() => m.parseArgs(["--fps", "0"])).toThrow();
  });
});
