// Check a scroll-film config: scene ranges, flash safety, assets, declared image rights.
//   node film-check.mjs film.config.json [--public ./public]
// Exit 0 clean, 1 problems, 2 could not run. Output is capped at 40 lines. Reads text and file names only.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { checkFilm, formatProblems } from "./_film.mjs";

export function run(argv) {
  const file = argv.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("usage: film-check.mjs film.config.json [--public ./public]");
  const cfg = JSON.parse(readFileSync(file, "utf8"));
  const i = argv.indexOf("--public");
  const root = i >= 0 ? path.resolve(argv[i + 1] ?? ".") : null;
  const dir = typeof cfg.base === "string" && root ? path.join(root, cfg.base) : root;
  const exists = dir ? (f) => existsSync(path.join(dir, f)) : undefined;
  const problems = checkFilm(cfg, exists);
  return { code: problems.length ? 1 : 0, out: formatProblems(problems) };
}

function main() {
  try {
    const r = run(process.argv.slice(2));
    console.log(r.out.join("\n"));
    process.exit(r.code);
  } catch (e) {
    console.error(`film-check: ${e.message}`);
    process.exit(2);
  }
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
