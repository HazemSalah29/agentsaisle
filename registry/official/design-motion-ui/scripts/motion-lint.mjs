// Check a project's motion as text. Reads css, scss, html, vue, svelte, js, jsx, ts and tsx; never runs them.
//   node motion-lint.mjs [dir] [--fail-on-warning]
// Exit 0 clean, 1 findings, 2 could not run. Output is capped at 40 lines.
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { formatFindings, lintProject } from "./_motion.mjs";

const EXT = new Set([
  ".css",
  ".scss",
  ".html",
  ".vue",
  ".svelte",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".mjs",
]);
const SKIP = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "out",
  "coverage",
  ".turbo",
]);
export const MAX_FILES = 2000;
export const MAX_BYTES = 1048576;

export function collect(root) {
  const files = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (files.length >= MAX_FILES) return;
      if (e.isSymbolicLink()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP.has(e.name)) walk(full);
      } else if (EXT.has(path.extname(e.name)) && statSync(full).size <= MAX_BYTES) {
        files.push({ file: path.relative(root, full) || e.name, text: readFileSync(full, "utf8") });
      }
    }
  };
  walk(root);
  return files;
}

export function run(dir) {
  const root = path.resolve(dir);
  if (!statSync(root).isDirectory()) throw new Error(`${dir} is not a folder`);
  const findings = lintProject(collect(root));
  return { code: findings.length ? 1 : 0, out: formatFindings(findings) };
}

function main() {
  try {
    const r = run(process.argv[2] ?? ".");
    console.log(r.out.join("\n"));
    process.exit(r.code);
  } catch (e) {
    console.error(`motion-lint: ${e.message}`);
    process.exit(2);
  }
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
