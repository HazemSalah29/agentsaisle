import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadScript, skillFile } from "./load";

type Frame = Uint8Array;
interface Seg {
  kind: string;
  start: number;
  end: number;
  easing: string;
  box: { x0: number; x1: number } | null;
}
interface Motion {
  activity(f: Frame[]): number[];
  findCuts(a: number[]): number[];
  segments(f: Frame[], w: number, h: number): Seg[];
  holds(a: number[], min: number): Array<{ start: number; end: number }>;
  correlation(a: number[], b: number[]): number;
  easingGuess(v: number[]): string;
  compare(
    r: Frame[],
    c: Frame[],
    w: number,
    h: number,
    fps: number,
    level?: string,
  ): {
    pass: boolean;
    rows: Array<{ ok: boolean; startMs?: number; missing?: boolean }>;
    extra: unknown[];
    mismatch: number;
  };
}

let m: Motion;
beforeAll(async () => {
  m = await loadScript<Motion>("video-reanimate", "scripts/_motion.mjs");
});

const W = 32;
const H = 24;
/** A frame that is black with a white block `size` wide whose left edge is at `x`. */
const block = (x: number, size = 6): Frame => {
  const f = new Uint8Array(W * H);
  for (let y = 8; y < 8 + size; y++)
    for (let i = 0; i < size; i++) if (x + i < W) f[y * W + x + i] = 255;
  return f;
};
const flat = (v: number): Frame => new Uint8Array(W * H).fill(v);
/** 30 frames: still for 10, slides 10 frames to the right, still for 10. */
const slide = (shift = 0): Frame[] =>
  Array.from({ length: 30 }, (_, i) => block(Math.min(20, Math.max(0, i - 10 - shift) * 2)));

describe("video-reanimate maths", () => {
  it("finds one motion segment with its place and timing", () => {
    const s = m.segments(slide(), W, H);
    expect(s).toHaveLength(1);
    expect(s[0]!.kind).toBe("motion");
    expect(s[0]!.start).toBe(11);
    expect(s[0]!.end).toBeGreaterThanOrEqual(19);
    expect(s[0]!.box!.x0).toBe(0);
  });

  it("finds a cut and reports it apart from motion", () => {
    const frames = [...Array(5).fill(flat(10)), ...Array(5).fill(flat(200))] as Frame[];
    expect(m.findCuts(m.activity(frames))).toEqual([5]);
    expect(m.segments(frames, W, H).map((s) => s.kind)).toEqual(["cut"]);
  });

  it("finds holds longer than the minimum", () => {
    const act = m.activity(slide());
    expect(m.holds(act, 8).length).toBeGreaterThanOrEqual(1);
    expect(m.holds(act, 25)).toEqual([]);
  });

  it("guesses easing from where the change peaks", () => {
    expect(m.easingGuess([1, 1, 1, 1, 1, 1])).toBe("linear");
    expect(m.easingGuess([9, 6, 3, 1, 0.5, 0.2])).toMatch(/ease-out/);
    expect(m.easingGuess([0.2, 0.5, 1, 3, 6, 9])).toMatch(/ease-in /);
    expect(m.easingGuess([1, 3, 9, 9, 3, 1])).toBe("ease-in-out");
    expect(m.easingGuess([1, 2])).toMatch(/too short/);
  });

  it("correlates curves", () => {
    expect(m.correlation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(m.correlation([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1);
    expect(m.correlation([0, 0], [0, 0])).toBe(1);
    expect(m.correlation([0, 0], [0, 1])).toBe(0);
  });

  it("passes an identical copy", () => {
    const r = m.compare(slide(), slide(), W, H, 30);
    expect(r.pass).toBe(true);
    expect(r.mismatch).toBe(0);
  });

  it("reports a late copy in milliseconds and fails it", () => {
    const r = m.compare(slide(), slide(5), W, H, 30);
    expect(r.pass).toBe(false);
    expect(r.rows[0]!.ok).toBe(false);
    expect(Math.round(r.rows[0]!.startMs!)).toBe(Math.round((5 / 30) * 1000));
  });

  it("allows a copy within the motion tolerance but not the pixel one", () => {
    const near = slide(2);
    expect(m.compare(slide(), near, W, H, 30, "motion").rows[0]!.ok).toBe(true);
    expect(m.compare(slide(), near, W, H, 30, "pixel").pass).toBe(false);
  });

  it("reports a missing part and an extra part", () => {
    const still = Array.from({ length: 30 }, () => block(0));
    expect(m.compare(slide(), still, W, H, 30).rows[0]!.missing).toBe(true);
    const r = m.compare(still, slide(), W, H, 30);
    expect(r.extra).toHaveLength(1);
    expect(r.pass).toBe(false);
  });

  it("rejects an unknown level", () => {
    expect(() => m.compare(slide(), slide(), W, H, 30, "loose")).toThrow(/Unknown level/);
  });
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
describe.skipIf(!hasFfmpeg)("video-reanimate scripts with FFmpeg", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "reanimate-"));
  const make = (name: string, delay: number) => {
    const out = path.join(dir, name);
    const r = spawnSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=320x240:d=3:r=30",
        "-f",
        "lavfi",
        "-i",
        "color=c=white:s=40x40:d=3:r=30",
        "-filter_complex",
        `[0][1]overlay=x='if(lt(t,${1 + delay}),0,if(lt(t,${2 + delay}),(t-${1 + delay})*200,200))':y=100`,
        out,
      ],
      { encoding: "utf8" },
    );
    expect(r.status, r.stderr).toBe(0);
    return out;
  };
  const run = (script: string, ...args: string[]) =>
    spawnSync("node", [skillFile("video-reanimate", `scripts/${script}`), ...args], {
      encoding: "utf8",
    });

  it("measures a clip, writes the spec, and compares clips by exit code", () => {
    const a = make("a.mp4", 0);
    const b = make("b.mp4", 0.4);
    const out = path.join(dir, "out");
    const motion = run("motion.mjs", a, "--out", out);
    expect(motion.status, motion.stderr).toBe(0);
    expect(readFileSync(path.join(out, "spec.md"), "utf8")).toContain("| 1 | motion |");
    expect(run("compare.mjs", a, a).status).toBe(0);
    const late = run("compare.mjs", a, b);
    expect(late.status).toBe(1);
    expect(late.stdout).toMatch(/NOT YET/);
    expect(late.stdout).toMatch(/\+\d+ ms/);
  });

  it("writes both sheets", () => {
    const a = make("c.mp4", 0);
    const b = make("d.mp4", 0.2);
    for (const args of [
      ["filmstrip", a, "--out", path.join(dir, "f.png"), "--count", "6"],
      ["compare", a, b, "--out", path.join(dir, "c.png"), "--count", "3"],
    ]) {
      const r = run("sheet.mjs", ...args);
      expect(r.status, r.stderr).toBe(0);
    }
    rmSync(dir, { recursive: true, force: true });
  });

  it("fails clearly on a missing file and on bad usage", () => {
    expect(run("compare.mjs").status).toBe(2);
    expect(run("motion.mjs", path.join(dir, "nope.mp4")).status).toBe(2);
  });
});
