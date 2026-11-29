#!/usr/bin/env node
// sheet: makes one picture to look at. `filmstrip` tiles frames of one clip over time; `compare` stacks
// reference, copy and their difference side by side for the same moments. Uses ffmpeg only; writes a PNG.
// Usage: node sheet.mjs filmstrip <video> --out sheet.png [--count 24] [--cols 6]
//        node sheet.mjs compare <reference> <copy> --out sheet.png [--count 8]
import { isEntry, parseArgs, probe } from "./_lib.mjs";
import { spawnSync } from "node:child_process";

/** The ffmpeg arguments for a filmstrip of `count` evenly spaced frames. */
export function filmstripArgs(file, out, { count, cols, seconds }) {
  const rows = Math.ceil(count / cols);
  const rate = count / Math.max(seconds, 0.1);
  return [
    "-v",
    "error",
    "-y",
    "-i",
    file,
    "-vf",
    `fps=${rate},scale=240:-2,tile=${cols}x${rows}`,
    "-frames:v",
    "1",
    out,
  ];
}

/** The ffmpeg arguments for reference | copy | difference rows at `count` moments. */
export function compareArgs(ref, copy, out, { count, seconds, width, height }) {
  const rate = count / Math.max(seconds, 0.1);
  const w = 200;
  const h = Math.max(2, Math.round((w * height) / width / 2) * 2);
  const f =
    `[0:v]fps=${rate},scale=${w}:${h}[a];[1:v]fps=${rate},scale=${w}:${h}[b];` +
    `[a]split[a1][a2];[b]split[b1][b2];[a2][b2]blend=all_mode=difference,format=gray,eq=brightness=0.1:contrast=3,format=yuv420p[d];` +
    `[a1][b1][d]hstack=3,tile=1x${count}`;
  return ["-v", "error", "-y", "-i", ref, "-i", copy, "-filter_complex", f, "-frames:v", "1", out];
}

function main() {
  try {
    const { flags, positional } = parseArgs(process.argv.slice(2), {
      strings: ["out", "count", "cols"],
    });
    const [mode, a, b] = positional;
    if (!flags.out || !["filmstrip", "compare"].includes(mode) || !a || (mode === "compare" && !b))
      throw new Error(
        "Usage: node sheet.mjs filmstrip <video> --out sheet.png | node sheet.mjs compare <reference> <copy> --out sheet.png",
      );
    const info = probe(a);
    const args =
      mode === "filmstrip"
        ? filmstripArgs(a, flags.out, {
            count: Number(flags.count ?? 24),
            cols: Number(flags.cols ?? 6),
            seconds: info.seconds,
          })
        : compareArgs(a, b, flags.out, {
            count: Number(flags.count ?? 8),
            seconds: info.seconds,
            width: info.width,
            height: info.height,
          });
    const r = spawnSync("ffmpeg", args, { encoding: "utf8" });
    if (r.error?.code === "ENOENT")
      throw new Error("ffmpeg is not installed. Run video-core's doctor.mjs for the install line.");
    if (r.status !== 0)
      throw new Error(`ffmpeg failed: ${(r.stderr || "").trim().split("\n").slice(-2).join(" ")}`);
    console.log(`Wrote ${flags.out}. Open it and look at every row.`);
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}

if (isEntry(import.meta.url)) main();
