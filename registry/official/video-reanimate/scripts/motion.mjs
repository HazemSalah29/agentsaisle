#!/usr/bin/env node
// motion: studies a reference clip and writes what moves, when, where and how, plus a spec to fill in.
// Reads one video or gif; writes motion.json and spec.md into --out (default ./reanimate/<name>). Uses ffmpeg only.
// Usage: node motion.mjs <video> [--out dir] [--fps 30] [--start s] [--end s] [--crop w:h:x:y]
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { activity, holds, segments } from "./_motion.mjs";
import { capLines, isEntry, parseArgs, readFrames } from "./_lib.mjs";

const t = (frame, fps) => (frame / fps).toFixed(2);
const pct = (v) => `${Math.round(v * 100)}%`;

/** The analysis of one clip, as plain data. */
export function analyze(file, opts = {}) {
  const { frames, w, h, fps, info } = readFrames(file, opts);
  const act = activity(frames);
  const segs = segments(frames, w, h);
  return {
    file: path.basename(file),
    source: { width: info.width, height: info.height, fps: info.fps, seconds: info.seconds },
    analysed: { fps, frames: frames.length, seconds: frames.length / fps, thumb: { w, h } },
    segments: segs.map((s, i) => ({
      id: i + 1,
      ...s,
      startSec: s.start / fps,
      endSec: (s.end + 1) / fps,
    })),
    holds: holds(act, Math.round(fps * 0.5)).map((x) => ({
      startSec: x.start / fps,
      endSec: (x.end + 1) / fps,
    })),
    peakChange: Math.max(0, ...act),
  };
}

/** The spec skeleton: one row per moving thing; the "?" columns are for the agent to fill from the frames. */
export function specText(a) {
  const rows = a.segments.map((s) => {
    const where = s.box
      ? `x ${pct(s.box.x0)}-${pct(s.box.x1)}, y ${pct(s.box.y0)}-${pct(s.box.y1)}`
      : "whole frame";
    return `| ${s.id} | ${s.kind} | ${s.startSec.toFixed(2)} | ${(s.endSec - s.startSec).toFixed(2)} | ${where} | ${s.easing} | ? | ? |`;
  });
  return [
    `# Motion spec: ${a.file}`,
    "",
    "- **Target**: ? (what is being copied, as the user said it)",
    "- **Fidelity**: ? (motion-faithful or pixel-faithful)",
    "- **Length**: " +
      `${a.analysed.seconds.toFixed(2)} s at ${a.analysed.fps} fps (source ${a.source.width}x${a.source.height})`,
    "",
    "Times and places are measured; easing is an estimate. Fill every `?` by reading the frames, then build from this table.",
    "",
    "| # | what | start s | lasts s | where it moves | easing (estimate) | what it is | scene kind |",
    "|---|------|---------|---------|----------------|-------------------|------------|------------|",
    ...rows,
    "",
    "Holds (nothing moves): " +
      (a.holds.length
        ? a.holds.map((x) => `${x.startSec.toFixed(2)}-${x.endSec.toFixed(2)} s`).join(", ")
        : "none"),
    "",
  ].join("\n");
}

function main() {
  try {
    const { flags, positional } = parseArgs(process.argv.slice(2), {
      strings: ["out", "fps", "start", "end", "crop"],
    });
    const file = positional[0];
    if (!file)
      throw new Error(
        "Usage: node motion.mjs <video> [--out dir] [--fps 30] [--start s] [--end s] [--crop w:h:x:y]",
      );
    const num = (v) => (v === undefined ? undefined : Number(v));
    const a = analyze(file, {
      fps: num(flags.fps) ?? 30,
      start: num(flags.start),
      end: num(flags.end),
      crop: flags.crop,
    });
    const out = flags.out ?? path.join("reanimate", path.parse(file).name);
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, "motion.json"), `${JSON.stringify(a, null, 2)}\n`);
    writeFileSync(path.join(out, "spec.md"), specText(a));
    const lines = [
      `${a.file}: ${a.analysed.seconds.toFixed(2)} s, ${a.segments.length} moving parts, ${a.holds.length} holds`,
      ...a.segments.map(
        (s) =>
          `  #${s.id} ${s.kind} ${t(s.start, a.analysed.fps)}-${t(s.end + 1, a.analysed.fps)} s, ${s.easing}`,
      ),
      `Wrote ${path.join(out, "motion.json")} and ${path.join(out, "spec.md")}`,
    ];
    console.log(capLines(lines));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}

if (isEntry(import.meta.url)) main();
