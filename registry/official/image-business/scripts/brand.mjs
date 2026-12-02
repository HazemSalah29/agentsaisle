#!/usr/bin/env node
// Create or check image.brand.json: the colours, fonts and logo every image from this skill uses.
//   node brand.mjs init --name "Acme" --primary "#1a56db" --background "#ffffff" --text "#111827" [--accent "#f59e0b"] [--logo logo.png]
//   node brand.mjs check [--file image.brand.json]
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { validateBrand } from "./_lib.mjs";

export const BRAND_FILE = "image.brand.json";

export function buildBrand(opts) {
  const brand = {
    name: opts.name,
    colors: { primary: opts.primary, background: opts.background, text: opts.text },
    fonts: {},
  };
  if (opts.accent) brand.colors.accent = opts.accent;
  if (opts.display) brand.fonts.display = opts.display;
  if (opts.body) brand.fonts.body = opts.body;
  if (opts.logo) brand.logo = opts.logo;
  return brand;
}

function flags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++)
    if (argv[i].startsWith("--"))
      out[argv[i].slice(2)] = argv[i + 1]?.startsWith("--") ? true : argv[++i];
  return out;
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const f = flags(rest);
  const file = path.resolve(String(f.file ?? BRAND_FILE));
  if (cmd === "init") {
    const brand = buildBrand({
      name: f.name,
      primary: f.primary,
      background: f.background ?? "#ffffff",
      text: f.text ?? "#111827",
      accent: f.accent,
      display: f.display,
      body: f.body,
      logo: f.logo,
    });
    const problems = validateBrand(brand);
    if (problems.length) {
      console.log("brand: not written.");
      for (const p of problems) console.log(`  - ${p}`);
      process.exit(1);
    }
    if (existsSync(file) && !f.force) {
      console.log(`brand: ${path.basename(file)} already exists. Pass --force to replace it.`);
      process.exit(1);
    }
    writeFileSync(file, JSON.stringify(brand, null, 2) + "\n");
    console.log(`brand: wrote ${path.basename(file)} for "${brand.name}".`);
    return;
  }
  if (cmd === "check") {
    let brand;
    try {
      brand = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      console.log(`brand: cannot read ${file}. Run "brand.mjs init" first.`);
      process.exit(2);
    }
    const problems = validateBrand(brand);
    if (brand.logo && !existsSync(path.resolve(path.dirname(file), brand.logo)))
      problems.push(`logo file not found: ${brand.logo}`);
    if (problems.length) {
      console.log("brand: problems found.");
      for (const p of problems) console.log(`  - ${p}`);
      process.exit(1);
    }
    console.log(`brand: ${path.basename(file)} is valid.`);
    return;
  }
  console.log(
    'usage: brand.mjs init --name N --primary "#hex" [--background --text --accent --logo] | check [--file F]',
  );
  process.exit(2);
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
