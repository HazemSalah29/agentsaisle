// Print or write motion tokens for one personality.
//   node motion-tokens.mjs --personality calm [--format css|json|tailwind] [--write path] [--force]
// Dry run by default (prints). Exit 0 ok, 2 could not run.
import { existsSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PERSONALITIES, renderTokens } from "./_motion.mjs";

export function parseArgs(argv) {
  const o = { personality: "calm", format: "css", write: null, force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--personality") o.personality = argv[++i];
    else if (a === "--format") o.format = argv[++i];
    else if (a === "--write") o.write = argv[++i];
    else if (a === "--force") o.force = true;
    else if (a === "--list") o.list = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

export function run(argv) {
  const o = parseArgs(argv);
  if (o.list)
    return { code: 0, out: Object.entries(PERSONALITIES).map(([k, v]) => `${k}: ${v.note}`) };
  const text = renderTokens(o.personality, o.format);
  if (!o.write) return { code: 0, out: text.trimEnd().split("\n") };
  const file = path.resolve(o.write);
  if (existsSync(file) && !o.force)
    throw new Error(`${o.write} exists; pass --force to replace it`);
  writeFileSync(file, text);
  return { code: 0, out: [`wrote ${o.write} (${o.personality}, ${o.format})`] };
}

function main() {
  try {
    const r = run(process.argv.slice(2));
    console.log(r.out.join("\n"));
    process.exit(r.code);
  } catch (e) {
    console.error(`motion-tokens: ${e.message}`);
    process.exit(2);
  }
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
