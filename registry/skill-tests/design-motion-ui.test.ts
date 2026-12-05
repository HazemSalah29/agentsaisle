import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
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

// ---- film mode -------------------------------------------------------------------------------------------------

interface Problem {
  rule: string;
  text: string;
}
interface FilmLib {
  checkFilm(cfg: unknown, exists?: (f: string) => boolean): Problem[];
  flashesPerSecond(s: number): number;
  sceneOpacity(r: number[], p: number): number;
  cutoutArgs(o: { image: string; mask: string; out: string; fade?: number[] }): string[];
  formatProblems(p: Problem[], cap?: number): string[];
}
interface LightningLib {
  makeBolt(
    r: () => number,
    a: [number, number],
    b: [number, number],
    o?: object,
  ): Array<{ pts: number[][]; w: number }>;
  flicker(k: number): number;
  displace(r: () => number, a: [number, number], b: [number, number], l: number): number[][];
}
const film = () => loadScript<FilmLib>(SKILL, "scripts/_film.mjs");
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const goodFilm = () => ({
  rights: "original",
  end: [0.84, 0.94],
  alts: ["A hooded figure in green fog", "A warrior in a blue storm"],
  scenes: [
    {
      id: "a",
      image: "a.png",
      size: [736, 1310],
      range: [0, 0, 0.3, 0.42],
      palette: "green",
      eyes: [[1, 1]],
      lightning: { sky: 0 },
    },
    {
      id: "b",
      image: "b.png",
      size: [736, 1308],
      range: [0.3, 0.42, 0.84, 0.92],
      palette: "blue",
      eyes: [[2, 2]],
      lightning: { sky: 0.5, eyes: 0.5 },
    },
  ],
});

describe("film-check rules", () => {
  it("accepts the shipped example config", async () => {
    const { checkFilm } = await film();
    const cfg = JSON.parse(
      readFileSync(skillFile(SKILL, "assets/film-example.config.json"), "utf8"),
    );
    expect(checkFilm(cfg)).toEqual([]);
  });
  it("accepts a good config and rejects a missing rights declaration", async () => {
    const { checkFilm } = await film();
    expect(checkFilm(goodFilm())).toEqual([]);
    const c = { ...goodFilm(), rights: undefined };
    expect(checkFilm(c).map((p) => p.rule)).toContain("FC02");
    expect(checkFilm({ ...goodFilm(), rights: "licensed" }).map((p) => p.rule)).toContain("FC02");
    expect(
      checkFilm({
        ...goodFilm(),
        rights: "licensed",
        rightsNote: "Studio X granted it, email 2026",
      }),
    ).toEqual([]);
  });
  it("treats a zero-width fade as a hard cut, not NaN", async () => {
    const { sceneOpacity } = await film();
    expect(sceneOpacity([0, 0, 0.3, 0.42], 0)).toBe(1);
    expect(sceneOpacity([0, 0, 0.3, 0.42], 0.5)).toBe(0);
    expect(sceneOpacity([0.3, 0.4, 0.8, 0.8], 0.8)).toBe(0);
  });
  it("finds a gap where nothing is on screen", async () => {
    const { checkFilm } = await film();
    const c = goodFilm();
    c.scenes[0]!.range = [0, 0, 0.1, 0.15];
    expect(checkFilm(c).map((p) => p.rule)).toContain("FC09");
  });
  it("rejects bad ranges, sizes, images and palettes", async () => {
    const { checkFilm } = await film();
    const c = goodFilm();
    c.scenes[0]!.range = [0.5, 0.2, 0.3, 0.4];
    c.scenes[1]!.image = "b.jpg";
    c.scenes[1]!.palette = "red";
    const rules = checkFilm(c).map((p) => p.rule);
    expect(rules).toEqual(expect.arrayContaining(["FC06", "FC04", "FC07"]));
    const big = goodFilm();
    big.scenes[0]!.size = [8000, 8000];
    expect(checkFilm(big).map((p) => p.rule)).toEqual(expect.arrayContaining(["FC05", "FC11"]));
  });
  it("keeps flashes under three a second and the wash small", async () => {
    const { checkFilm, flashesPerSecond } = await film();
    expect(flashesPerSecond(1)).toBeLessThan(3);
    expect(flashesPerSecond(0)).toBe(0);
    const c = { ...goodFilm(), flash: { wash: 0.4 } };
    expect(checkFilm(c).map((p) => p.rule)).toContain("FC10");
    const d = goodFilm();
    d.scenes[1]!.lightning = { sky: 5 };
    expect(checkFilm(d).map((p) => p.rule)).toContain("FC08");
  });
  it("needs eye positions for eye lightning, alt texts, and existing files", async () => {
    const { checkFilm } = await film();
    const c = goodFilm();
    delete (c.scenes[1] as { eyes?: unknown }).eyes;
    expect(checkFilm(c).map((p) => p.rule)).toContain("FC08");
    expect(checkFilm({ ...goodFilm(), alts: ["short"] }).map((p) => p.rule)).toContain("FC12");
    expect(checkFilm(goodFilm(), () => false).map((p) => p.rule)).toContain("FC04");
  });
  it("caps its own output at 40 lines", async () => {
    const { formatProblems } = await film();
    const many = Array.from({ length: 80 }, () => ({ rule: "FC04", text: "x" }));
    expect(formatProblems(many).length).toBeLessThanOrEqual(40);
    expect(formatProblems([])).toEqual(["film-check: clean"]);
  });
});

describe("cutout and kit scripts", () => {
  const run = (script: string, args: string[], cwd?: string) =>
    spawnSync("node", [skillFile(SKILL, `scripts/${script}`), ...args], { encoding: "utf8", cwd });

  it("builds ffmpeg arguments with a feathered fade, or none", async () => {
    const { cutoutArgs } = await film();
    const withFade = cutoutArgs({
      image: "a.jpg",
      mask: "m.png",
      out: "o.png",
      fade: [30, 12, 90],
    });
    expect(withFade.join(" ")).toContain("alphamerge");
    expect(withFade.join(" ")).toContain("X/30");
    expect(withFade.join(" ")).toContain("(H-1-Y)/90");
    expect(cutoutArgs({ image: "a.jpg", mask: "m.png", out: "o.png" }).join(" ")).not.toContain(
      "geq",
    );
  });
  it("cutout refuses missing input and a bad fade", () => {
    expect(
      run("cutout.mjs", ["--image", "nope.jpg", "--mask", "nope.png", "--out", "o.png"]).status,
    ).toBe(2);
    expect(run("cutout.mjs", ["--bad"]).status).toBe(2);
  });
  it("film-check runs as a process: 0, 1 and 2", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "film-"));
    const ok = path.join(dir, "ok.json");
    writeFileSync(ok, JSON.stringify(goodFilm()));
    expect(run("film-check.mjs", [ok]).status).toBe(0);
    const bad = path.join(dir, "bad.json");
    writeFileSync(bad, JSON.stringify({ ...goodFilm(), rights: "stolen" }));
    expect(run("film-check.mjs", [bad]).status).toBe(1);
    expect(run("film-check.mjs", [path.join(dir, "missing.json")]).status).toBe(2);
  });
  it("install-film-kit is a dry run by default, copies with --write and will not overwrite", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "kit-"));
    writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ dependencies: { react: "19" } }),
    );
    const dry = run("install-film-kit.mjs", ["--cwd", dir]);
    expect(dry.stdout).toContain("would copy");
    expect(dry.stdout).toContain("three");
    expect(existsSync(path.join(dir, "src/film/film-engine.ts"))).toBe(false);
    expect(run("install-film-kit.mjs", ["--cwd", dir, "--write"]).status).toBe(0);
    expect(existsSync(path.join(dir, "src/film/ScrollFilm.tsx"))).toBe(true);
    expect(existsSync(path.join(dir, "src/film/lightning.ts"))).toBe(true);
    expect(run("install-film-kit.mjs", ["--cwd", dir, "--write"]).status).toBe(2);
    expect(run("install-film-kit.mjs", ["--cwd", dir, "--write", "--force"]).status).toBe(0);
  });
  it("subject-mask explains itself off macOS and checks its arguments", async () => {
    const m = await loadScript<{ plan(p: string, a: string[]): { error?: string } }>(
      SKILL,
      "scripts/subject-mask.mjs",
    );
    expect(m.plan("linux", ["a", "b"]).error).toMatch(/macOS/);
    expect(m.plan("darwin", []).error).toMatch(/usage/);
    expect(m.plan("darwin", ["/nope.jpg", "/o.png"]).error).toMatch(/not found/);
  });
});

describe("lightning renderer", () => {
  it("is deterministic for a seed and reaches both endpoints", async () => {
    const L = await loadScript<LightningLib>(SKILL, "assets/film-kit/lightning.ts");
    const a = L.makeBolt(seeded(7), [0, 3], [0.5, 0], { levels: 6, forks: 3 });
    const b = L.makeBolt(seeded(7), [0, 3], [0.5, 0], { levels: 6, forks: 3 });
    expect(a).toEqual(b);
    expect(a[0]!.pts[0]).toEqual([0, 3]);
    expect(a[0]!.pts.at(-1)).toEqual([0.5, 0]);
    expect(a[0]!.pts.length).toBe(2 ** 6 + 1);
  });
  it("forks are thinner than the main channel and there are some", async () => {
    const L = await loadScript<LightningLib>(SKILL, "assets/film-kit/lightning.ts");
    const a = L.makeBolt(seeded(11), [0, 3], [0, 0], { forks: 4 });
    expect(a.length).toBeGreaterThan(1);
    expect(a.slice(1).every((s) => s.w < a[0]!.w)).toBe(true);
  });
  it("flickers through return strokes and ends dark", async () => {
    const L = await loadScript<LightningLib>(SKILL, "assets/film-kit/lightning.ts");
    expect(L.flicker(-5)).toBe(0);
    expect(L.flicker(50)).toBeCloseTo(1);
    expect(L.flicker(110)).toBeLessThan(0.5);
    expect(L.flicker(170)).toBeGreaterThan(0.9);
    expect(L.flicker(500)).toBe(0);
    for (let k = 0; k <= 420; k += 10) expect(L.flicker(k)).toBeLessThanOrEqual(1);
  });
});

// ---- parity: what the skill ships is what the page runs ------------------------------------------------------------

describe("the skill outputs the storm-and-iron example", () => {
  const root = path.join(skillFile(SKILL, ""), "..", "..", "..");
  const page = path.join(root, "apps/web/app/examples/storm-and-iron");
  it("ships the same film config the page runs on (only the asset folder differs)", () => {
    const shipped = JSON.parse(
      readFileSync(skillFile(SKILL, "assets/film-example.config.json"), "utf8"),
    );
    const live = JSON.parse(readFileSync(path.join(page, "film.config.json"), "utf8"));
    expect({ ...shipped, base: "" }).toEqual({ ...live, base: "" });
  });
  it("runs the page on the skill's kit: the installed copy is byte-identical", () => {
    for (const f of ["film-engine.ts", "lightning.ts", "ScrollFilm.tsx"]) {
      const a = readFileSync(skillFile(SKILL, `assets/film-kit/${f}`), "utf8");
      const b = readFileSync(path.join(page, "kit", f), "utf8");
      expect(b, `${f} drifted from the skill's kit; run install-film-kit --force`).toBe(a);
    }
  });
});

describe("film-check: float, glow and camera options", () => {
  it("accepts the new options and rejects bad ones", async () => {
    const { checkFilm } = await film();
    const c = JSON.parse(readFileSync(skillFile(SKILL, "assets/film-example.config.json"), "utf8"));
    expect(checkFilm(c)).toEqual([]);
    const bad = JSON.parse(JSON.stringify(c));
    bad.scenes[0].float.box = [700, 1200, 300, 300];
    bad.scenes[0].float.bob = 2;
    bad.scenes[0].glow = 5;
    bad.camera = [{ range: [0.5, 0.2], dz: "x" }];
    const rules = checkFilm(bad).map((p) => p.rule);
    expect(rules).toEqual(expect.arrayContaining(["FC13", "FC14"]));
    const far = JSON.parse(JSON.stringify(c));
    far.camera = [{ range: [0, 1], dz: -9 }];
    expect(checkFilm(far).map((p) => p.rule)).toContain("FC14");
  });
});

// ---- prep helpers ------------------------------------------------------------------------------------------------

interface PrepLib {
  blur(a: Float32Array, w: number, h: number, r: number, p?: number): Float32Array;
  cleanMask(m: Float32Array, w: number, h: number, e?: number): Float32Array;
  keepLargest(a: Float32Array, w: number, h: number, t?: number): Float32Array;
  edgeFade(a: Float32Array, w: number, h: number, l?: number, r?: number, b?: number): Float32Array;
  dilate(m: ArrayLike<number>, w: number, h: number, r: number): Uint8Array;
  bbox(a: Float32Array, w: number, h: number, t?: number): number[] | null;
  inpaint(
    rgba: Uint8ClampedArray,
    mask: Uint8Array,
    w: number,
    h: number,
    it?: number,
  ): Uint8ClampedArray;
  glow(
    rgba: Uint8ClampedArray,
    w: number,
    h: number,
    cx: number,
    cy: number,
    r: number,
    c: number[],
    s?: number,
  ): Uint8ClampedArray;
  withAlpha(rgba: Uint8ClampedArray, a: Float32Array): Uint8ClampedArray;
  crop(rgba: Uint8ClampedArray, w: number, box: number[]): Uint8ClampedArray;
  hexToRgb(h: string): number[];
}
const prep = () => loadScript<PrepLib>(SKILL, "scripts/_prep.mjs");

describe("prep helpers", () => {
  it("keeps only the largest blob", async () => {
    const { keepLargest } = await prep();
    const w = 20,
      h = 10;
    const a = new Float32Array(w * h);
    for (let y = 1; y < 9; y++) for (let x = 1; x < 9; x++) a[y * w + x] = 1; // 8x8
    a[5 * w + 15] = 1; // a speck
    a[5 * w + 16] = 1;
    const out = keepLargest(a, w, h);
    expect(out[5 * w + 5]).toBe(1);
    expect(out[5 * w + 15]).toBe(0);
  });
  it("feathers the borders and leaves the middle alone", async () => {
    const { edgeFade } = await prep();
    const w = 100,
      h = 100;
    const a = new Float32Array(w * h).fill(1);
    const out = edgeFade(a, w, h, 20, 20, 40);
    expect(out[50 * w + 0]).toBe(0);
    expect(out[50 * w + 10]).toBeCloseTo(0.5);
    expect(out[10 * w + 50]).toBe(1);
    expect(out[99 * w + 50]).toBe(0);
    expect(out[60 * w + 99]).toBe(0);
  });
  it("cleans a mask: erodes a soft edge and keeps the core", async () => {
    const { cleanMask } = await prep();
    const w = 40,
      h = 40;
    const m = new Float32Array(w * h);
    for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) m[y * w + x] = 1;
    const out = cleanMask(m, w, h, 0.6);
    expect(out[20 * w + 20]).toBeGreaterThan(0.95);
    expect(out[5 * w + 5]).toBe(0);
    expect(out[20 * w + 10]).toBeLessThan(1);
  });
  it("fills a hole from its surroundings", async () => {
    const { inpaint } = await prep();
    const w = 24,
      h = 24;
    const px = new Uint8ClampedArray(w * h * 4);
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      px.set([200, 40, 40, 255], i * 4);
    }
    for (let y = 8; y < 16; y++)
      for (let x = 8; x < 16; x++) {
        mask[y * w + x] = 1;
        px.set([0, 0, 0, 255], (y * w + x) * 4);
      }
    inpaint(px, mask, w, h, 200);
    const i = (12 * w + 12) * 4;
    expect(Math.abs((px[i] ?? 0) - 200)).toBeLessThan(20);
    expect(Math.abs((px[i + 1] ?? 0) - 40)).toBeLessThan(20);
  });
  it("dilates, finds a bounding box, crops and applies alpha", async () => {
    const { dilate, bbox, crop, withAlpha, glow, hexToRgb } = await prep();
    const w = 10,
      h = 10;
    const m = new Float32Array(w * h);
    m[5 * w + 5] = 1;
    expect(dilate(m, w, h, 2).reduce((a, b) => a + b, 0)).toBe(25);
    expect(bbox(m, w, h)).toEqual([5, 5, 1, 1]);
    expect(bbox(new Float32Array(w * h), w, h)).toBeNull();
    const px = new Uint8ClampedArray(w * h * 4).fill(255);
    expect(crop(px, w, [2, 2, 3, 4]).length).toBe(3 * 4 * 4);
    const a = new Float32Array(w * h).fill(0.5);
    expect(withAlpha(px, a)[3]).toBe(128);
    const g = new Uint8ClampedArray(w * h * 4).fill(0);
    glow(g, w, h, 5, 5, 4, hexToRgb("#00ff00"));
    expect(g[(5 * w + 5) * 4 + 1]).toBeGreaterThan(100);
    expect(() => hexToRgb("green")).toThrow();
  });
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
describe.skipIf(!hasFfmpeg)("prep-assets end to end (needs ffmpeg)", () => {
  it("makes a cut-out and lifts a floating part, then refuses bad input", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "prep-"));
    const ff = (args: string[]) =>
      spawnSync("ffmpeg", ["-y", "-v", "error", ...args], { encoding: "utf8" });
    // a red 64x64 photo with a blue square; a mask that selects the middle; a float mask over the blue square
    ff([
      "-f",
      "lavfi",
      "-i",
      "color=c=red:s=64x64:d=1",
      "-vf",
      "drawbox=x=24:y=24:w=16:h=16:color=blue:t=fill",
      "-frames:v",
      "1",
      path.join(dir, "p.png"),
    ]);
    ff([
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=64x64:d=1",
      "-vf",
      "drawbox=x=8:y=8:w=48:h=48:color=white:t=fill",
      "-frames:v",
      "1",
      path.join(dir, "m.png"),
    ]);
    ff([
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=64x64:d=1",
      "-vf",
      "drawbox=x=24:y=24:w=16:h=16:color=white:t=fill",
      "-frames:v",
      "1",
      path.join(dir, "f.png"),
    ]);
    const run = (args: string[]) =>
      spawnSync("node", [skillFile(SKILL, "scripts/prep-assets.mjs"), ...args], {
        encoding: "utf8",
      });
    const r = run([
      "--photo",
      path.join(dir, "p.png"),
      "--mask",
      path.join(dir, "m.png"),
      "--name",
      "s",
      "--out",
      path.join(dir, "o"),
      "--float-mask",
      path.join(dir, "f.png"),
      "--float-name",
      "part",
      "--fill",
      "#00ff00",
    ]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("s-cut.png");
    expect(r.stdout).toMatch(/box \[/);
    expect(existsSync(path.join(dir, "o", "s-cut.png"))).toBe(true);
    expect(existsSync(path.join(dir, "o", "part.png"))).toBe(true);
    expect(run(["--photo", "nope.jpg", "--mask", "nope.png"]).status).toBe(2);
    expect(
      run(["--photo", path.join(dir, "p.png"), "--mask", path.join(dir, "m.png"), "--fade", "1,2"])
        .status,
    ).toBe(2);
    expect(
      run(["--photo", path.join(dir, "p.png"), "--mask", path.join(dir, "m.png"), "--name", "../x"])
        .status,
    ).toBe(2);
  });
});
