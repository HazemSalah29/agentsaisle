#!/usr/bin/env node
// Scans a project as text for the Tweakpane version, the framework, tunable numeric constants in visual
// code and a dev-only guard. Read-only; it never runs project code and never touches the network.
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_LINES = 40;
const SKIP = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".turbo",
  "coverage",
  ".svelte-kit",
]);
const EXT = /\.(?:[cm]?[jt]sx?|vue|svelte)$/;
const MAX_FILES = 400;
const MAX_BYTES = 200_000;
const VISUAL =
  /requestAnimationFrame|getContext\(\s*["'](?:2d|webgl2?)["']|three|THREE\.|\bgsap\b|framer-motion|\bp5\b|\bPIXI\b|useFrame/;
const CONST =
  /^\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::\s*number\s*)?=\s*(-?\d+(?:\.\d+)?)\s*;?\s*(?:\/\/.*)?$/;
const GUARD =
  /import\.meta\.env\.DEV|NODE_ENV\s*[!=]==?\s*["'](?:production|development)["']|[?&]debug\b|["']debug["']/;

/** Major version of tweakpane from a package.json object, or null when it is not a dependency. */
export function tweakpaneMajor(pkg) {
  const all = { ...pkg?.dependencies, ...pkg?.devDependencies };
  const spec = all?.tweakpane;
  if (typeof spec !== "string") return null;
  const m = /(\d+)(?:\.|$)/.exec(spec.replace(/^[^\d]*/, ""));
  return m ? Number(m[1]) : null;
}

export function detectFramework(pkg) {
  const all = { ...pkg?.dependencies, ...pkg?.devDependencies };
  const has = (n) => typeof all[n] === "string";
  if (has("next")) return "next";
  if (has("react")) return "react";
  if (has("vue")) return "vue";
  if (has("svelte")) return "svelte";
  if (has("vite")) return "vite";
  return "plain";
}

/** Numeric constants worth exposing. Only files that look like visual code count. */
export function findTunables(text) {
  if (!VISUAL.test(text)) return [];
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const m = CONST.exec(line);
    if (!m) return;
    if (/^[A-Z0-9_]+$/.test(m[1]) && /(?:ID|PORT|VERSION|KEY|MAX_)/.test(m[1])) return;
    out.push({ name: m[1], value: Number(m[2]), line: i + 1 });
  });
  return out;
}

export const hasGuard = (text) => GUARD.test(text);
export const apiNames = (major) =>
  major === null
    ? "none (not installed)"
    : major >= 4
      ? "v4: addBinding, exportState"
      : "v3: addInput, addMonitor, exportPreset";

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (files.length >= MAX_FILES) break;
    if (SKIP.has(name) || name.startsWith(".")) continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, files);
    else if (EXT.test(name) && st.size <= MAX_BYTES) files.push(full);
  }
  return files;
}

export function scan(root) {
  let pkg = {};
  try {
    pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  } catch {
    /* no package.json: treat as a plain project */
  }
  const tunables = [];
  let guard = false;
  let panel = false;
  for (const file of walk(root)) {
    const text = readFileSync(file, "utf8");
    const rel = path.relative(root, file).split(path.sep).join("/");
    for (const t of findTunables(text)) tunables.push({ ...t, file: rel });
    if (/from\s+["']tweakpane["']/.test(text)) {
      panel = true;
      if (hasGuard(text)) guard = true;
    }
  }
  return { major: tweakpaneMajor(pkg), framework: detectFramework(pkg), tunables, panel, guard };
}

export function format(r, max = MAX_LINES) {
  const lines = [
    `Tweakpane: ${apiNames(r.major)}`,
    `Framework: ${r.framework}`,
    `Panel in code: ${r.panel ? (r.guard ? "yes, dev-only guard found" : "yes, NO dev-only guard found") : "no"}`,
    `Tunable constants: ${r.tunables.length}`,
  ];
  const room = max - lines.length - 1;
  for (const t of r.tunables.slice(0, Math.max(0, room)))
    lines.push(`  ${t.file}:${t.line}  ${t.name} = ${t.value}`);
  if (r.tunables.length > room) lines.push(`  ... ${r.tunables.length - room} more`);
  return lines.slice(0, max).join("\n");
}

const entry = process.argv[1] ? pathToFileURL(realpathSync(process.argv[1])).href : "";
if (import.meta.url === entry) {
  const root = path.resolve(process.argv[2] ?? ".");
  console.log(format(scan(root)));
}
