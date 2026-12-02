#!/usr/bin/env node
// Check finished images (and optionally the photos they were made from) against a target size, density and file size.
//   node check-image.mjs out/*.png --target 1080x1080
//   node check-image.mjs out/flyer.png --preset print-a4
//   node check-image.mjs --source photos/chair.jpg --need 2480x3508
// Reads header bytes only. Exit 0 clean, 1 findings, 2 could not run. Output is capped at 40 lines.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PRESETS, checkInfo, checkSource, parseSize, readImageInfo } from "./_lib.mjs";

export const WEB_MAX_BYTES = 5 * 1048576;

export function checkFile(file, opts) {
  if (!existsSync(file)) return [{ level: "error", text: "file not found" }];
  const bytes = statSync(file).size;
  const info = readImageInfo(readFileSync(file));
  const found = checkInfo(info, { ...opts, bytes });
  if (info && !existsSync(file.replace(/\.(png|jpe?g)$/i, "") + ".alt.txt"))
    found.push({ level: "warn", text: "no .alt.txt next to it (write alt text for the web)" });
  return found;
}

function main() {
  const argv = process.argv.slice(2);
  const get = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : null);
  const valueIdx = new Set(
    ["--target", "--preset", "--source", "--need"].flatMap((fl) =>
      argv.includes(fl) ? [argv.indexOf(fl), argv.indexOf(fl) + 1] : [],
    ),
  );
  const files = argv.filter((a, i) => !a.startsWith("--") && !valueIdx.has(i));
  let target = null,
    minDpi = null,
    maxBytes = null;
  try {
    if (get("--preset")) {
      const p = PRESETS[get("--preset")];
      if (!p) throw new Error(`unknown preset "${get("--preset")}"`);
      target = { w: p.w, h: p.h };
      if (p.group === "print") minDpi = p.dpi;
      if (p.group === "web" || p.group === "social") maxBytes = WEB_MAX_BYTES;
    }
    if (get("--target")) target = parseSize(get("--target"));
    if (get("--min-dpi")) minDpi = Number(get("--min-dpi"));
  } catch (e) {
    console.log(`check-image: ${e.message}`);
    process.exit(2);
  }
  if (!files.length && !get("--source")) {
    console.log(
      "usage: check-image.mjs FILE... [--target WxH | --preset NAME] [--min-dpi N] | --source PHOTO --need WxH",
    );
    process.exit(2);
  }
  const lines = [];
  let bad = 0;
  for (const file of files) {
    const found = checkFile(path.resolve(file), { target, minDpi, maxBytes });
    const errors = found.filter((x) => x.level === "error").length;
    if (errors) bad++;
    lines.push(`${found.length === 0 ? "ok  " : errors ? "FAIL" : "warn"} ${file}`);
    for (const x of found) lines.push(`     ${x.level}: ${x.text}`);
  }
  if (get("--source")) {
    const src = path.resolve(get("--source"));
    const info = existsSync(src) ? readImageInfo(readFileSync(src)) : null;
    const res = existsSync(src)
      ? checkSource(info, parseSize(get("--need") ?? "1080x1080"))
      : { level: "error", text: "file not found" };
    lines.push(`${res ? (res.level === "error" ? "FAIL" : "warn") : "ok  "} ${get("--source")}`);
    if (res) {
      lines.push(`     ${res.level}: ${res.text}`);
      if (res.level === "error") bad++;
    }
  }
  for (const l of lines.slice(0, 40)) console.log(l);
  if (lines.length > 40) console.log(`... ${lines.length - 40} more lines`);
  process.exit(bad ? 1 : 0);
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
