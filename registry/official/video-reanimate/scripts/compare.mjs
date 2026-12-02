#!/usr/bin/env node
// compare: measures how closely a copy moves like its reference. Both clips are read the same way (same rate,
// same size, same range), so the numbers measure the work and not the setup. Exit 0 pass, 1 not yet, 2 error.
// Usage: node compare.mjs <reference> <copy> [--level motion|pixel] [--fps 30] [--start s] [--end s] [--crop w:h:x:y] [--json file]
import { writeFileSync } from "node:fs";
import { compare } from "./_motion.mjs";
import { capLines, isEntry, parseArgs, readFrames } from "./_lib.mjs";

export const fmtMs = (v) => `${v >= 0 ? "+" : ""}${Math.round(v)} ms`;

/** Printable report lines for a compare() result. */
export function report(r) {
  const mark = (ok) => (ok ? "pass" : "FAIL");
  const lines = [
    `${r.level}-faithful check over ${r.frames} frames: ${r.pass ? "PASS" : "NOT YET"}`,
    `  moving parts   ${mark(r.checks.segments)}  (${r.rows.filter((x) => x.ok).length}/${r.rows.length} on time, ${r.extra.length} extra)`,
    `  motion curve   ${mark(r.checks.curve)}  similarity ${r.correlation.toFixed(2)}`,
    `  pixels         ${mark(r.checks.mismatch)}  mean mismatch ${(r.mismatch * 100).toFixed(1)}%`,
    `  length         ${mark(r.checks.length)}  ${Math.round(r.lengthMs)} ms apart`,
  ];
  r.rows.forEach((x, i) => {
    if (x.missing)
      lines.push(`  #${i + 1} ${x.kind} at ${(x.at / 1000).toFixed(2)} s: MISSING in the copy`);
    else if (!x.ok)
      lines.push(
        `  #${i + 1} ${x.kind} at ${(x.at / 1000).toFixed(2)} s: start ${fmtMs(x.startMs)}, end ${fmtMs(x.endMs)} (${x.easing[0]} vs ${x.easing[1]})`,
      );
  });
  r.extra.forEach((x) =>
    lines.push(`  extra ${x.kind} in the copy at ${(x.at / 1000).toFixed(2)} s`),
  );
  return lines;
}

function main() {
  try {
    const { flags, positional } = parseArgs(process.argv.slice(2), {
      strings: ["level", "fps", "start", "end", "crop", "json"],
    });
    const [refFile, copyFile] = positional;
    if (!refFile || !copyFile)
      throw new Error(
        "Usage: node compare.mjs <reference> <copy> [--level motion|pixel] [--fps 30] [--start s] [--end s] [--crop w:h:x:y] [--json file]",
      );
    const num = (v) => (v === undefined ? undefined : Number(v));
    const opts = {
      fps: num(flags.fps) ?? 30,
      start: num(flags.start),
      end: num(flags.end),
      crop: flags.crop,
    };
    const ref = readFrames(refFile, opts);
    // The copy is read at the reference's thumbnail size, so a different resolution never counts as a difference.
    const copy = readFrames(copyFile, { ...opts, crop: undefined, size: { w: ref.w, h: ref.h } });
    const r = compare(ref.frames, copy.frames, ref.w, ref.h, ref.fps, flags.level ?? "motion");
    if (flags.json) writeFileSync(flags.json, `${JSON.stringify(r, null, 2)}\n`);
    console.log(capLines(report(r)));
    process.exit(r.pass ? 0 : 1);
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}

if (isEntry(import.meta.url)) main();
