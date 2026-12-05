// Copy the film kit (engine, lightning, ScrollFilm component) into a project. Dry run by default.
//   node install-film-kit.mjs [--dest src/film] [--write] [--force]
// Only copies files and reads package.json. It never installs packages: it tells you to add `three`.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const KIT = path.join(here, "..", "assets", "film-kit");

export function parseArgs(argv) {
  const o = { dest: "src/film", write: false, force: false, cwd: process.cwd() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dest") o.dest = argv[++i];
    else if (a === "--write") o.write = true;
    else if (a === "--force") o.force = true;
    else if (a === "--cwd") o.cwd = argv[++i];
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

export function missingDeps(pkgText) {
  let pkg = {};
  try {
    pkg = JSON.parse(pkgText);
  } catch {
    /* treat as empty */
  }
  const have = { ...pkg.dependencies, ...pkg.devDependencies };
  return ["three", "@types/three", "react"].filter((d) => !have[d]);
}

export function run(argv) {
  const o = parseArgs(argv);
  const dest = path.resolve(o.cwd, o.dest);
  const files = readdirSync(KIT).filter((f) => /\.(ts|tsx)$/.test(f));
  const clash = files.filter((f) => existsSync(path.join(dest, f)));
  if (clash.length && !o.force)
    throw new Error(`${clash.join(", ")} already in ${o.dest}; pass --force to replace`);
  const out = [];
  if (o.write) {
    mkdirSync(dest, { recursive: true });
    for (const f of files) copyFileSync(path.join(KIT, f), path.join(dest, f));
  }
  out.push(`${o.write ? "copied" : "would copy"} ${files.join(", ")} to ${o.dest}`);
  const pkg = path.join(o.cwd, "package.json");
  const miss = existsSync(pkg)
    ? missingDeps(readFileSync(pkg, "utf8"))
    : ["three", "@types/three", "react"];
  if (miss.length) out.push(`add these packages yourself: ${miss.join(" ")}`);
  if (!o.write) out.push("dry run: add --write to copy");
  return { code: 0, out };
}

function main() {
  try {
    const r = run(process.argv.slice(2));
    console.log(r.out.join("\n"));
    process.exit(r.code);
  } catch (e) {
    console.error(`install-film-kit: ${e.message}`);
    process.exit(2);
  }
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
