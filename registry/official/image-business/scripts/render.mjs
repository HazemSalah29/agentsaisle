#!/usr/bin/env node
// Render a template to PNG or JPG with headless Chrome (through Playwright, which must already be installed).
//   node render.mjs --template product-shot --data data.json --preset social-square --out out/shot.png
//   node render.mjs --template banner --data data.json --size 1500x500 --scale 2 --out out/banner.png
// With --preset-list (several presets, comma separated, or "web", "social", "print") one file per preset is written
// into --out as a folder, each laid out for its own shape and density-tagged for print. Nothing is downloaded.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BRAND_FILE } from "./brand.mjs";
import {
  PRESETS,
  brandCss,
  fillTemplate,
  parseSize,
  requiredKeys,
  resolvePresets,
  setJpegDpi,
  setPngDpi,
  validateBrand,
} from "./_lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const TEMPLATES_DIR = path.join(here, "..", "assets", "templates");

export function listTemplates() {
  return [
    "product-shot",
    "headshot",
    "social-post",
    "banner",
    "ad",
    "hero",
    "brand-scene",
    "device-mockup",
  ];
}

export async function loadPlaywright(cwd) {
  for (const name of ["playwright", "@playwright/test"]) {
    try {
      const resolved = createRequire(path.join(cwd, "noop.js")).resolve(name);
      const mod = await import(pathToFileURL(resolved).href);
      const chromium = mod.chromium ?? mod.default?.chromium;
      if (chromium) return { chromium };
    } catch {
      /* try the next name */
    }
  }
  return null;
}

/** The full HTML for a template, brand and data, with images as file URLs. Throws on a missing key or file. */
export function buildHtml({ template, brand, data, cwd, base = TEMPLATES_DIR }) {
  const file = path.join(base, `${template}.html`);
  if (!existsSync(file))
    throw new Error(`unknown template "${template}". Known: ${listTemplates().join(", ")}`);
  const problems = validateBrand(brand);
  if (problems.length) throw new Error(`brand is not valid: ${problems.join("; ")}`);
  const lang = data.lang ?? "en";
  const rtl = /^(ar|he|fa|ur)(-|$)/i.test(lang);
  const merged = {
    focus: "50% 25%",
    scene: "workspace",
    layout: "phone",
    brandName: brand.name,
    lang,
    dir: rtl ? "rtl" : "ltr",
    ...data,
  };
  if (brand.logo) merged.brandLogo = brand.logo;
  const raw = readFileSync(file, "utf8");
  const missing = requiredKeys(raw).filter((k) => merged[k] === undefined || merged[k] === "");
  if (missing.length) throw new Error(`data is missing: ${missing.join(", ")}`);
  const toUrl = (p) => {
    const abs = path.resolve(cwd, p);
    if (!existsSync(abs)) throw new Error(`image not found: ${p}`);
    return pathToFileURL(abs).href;
  };
  const css = readFileSync(path.join(base, "_base.css"), "utf8");
  const html = fillTemplate(raw, merged, toUrl);
  // Base styles go first so a template's own styles can override them.
  return html.replace("</title>", `</title><style>${brandCss(brand)}\n${css}</style>`);
}

/** Render one image. Returns the path written. `page` is a Playwright page already open in a browser context. */
export async function renderToFile({ page, html, width, height, format, quality, out, dpi }) {
  const tmp = path.join(os.tmpdir(), `image-business-${process.pid}-${Date.now()}.html`);
  writeFileSync(tmp, html);
  try {
    await page.setViewportSize({ width, height });
    await page.goto(pathToFileURL(tmp).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() =>
      Promise.all(
        [...document.images].map((i) =>
          i.complete ? null : new Promise((r) => (i.onload = i.onerror = r)),
        ),
      ),
    );
    let buf = await page.screenshot({
      type: format === "jpg" ? "jpeg" : "png",
      ...(format === "jpg" ? { quality } : {}),
    });
    if (dpi) buf = format === "jpg" ? setJpegDpi(buf, dpi) : setPngDpi(buf, dpi);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, buf);
  } finally {
    try {
      (await import("node:fs")).rmSync(tmp, { force: true });
    } catch {
      /* ignore */
    }
  }
  return out;
}

function flags(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++)
    if (argv[i].startsWith("--"))
      o[argv[i].slice(2)] = argv[i + 1]?.startsWith("--") ? true : argv[++i];
  return o;
}

async function main() {
  const f = flags(process.argv.slice(2));
  const cwd = path.resolve(String(f.cwd ?? process.cwd()));
  if (!f.template || !f.out || (!f.preset && !f.size)) {
    console.log(
      "usage: render.mjs --template T --data data.json (--preset P[,P] | --size WxH [--scale N]) --out FILE_OR_DIR [--format png|jpg]",
    );
    console.log(`templates: ${listTemplates().join(", ")}`);
    process.exit(2);
  }
  let brand, data;
  try {
    brand = JSON.parse(readFileSync(path.resolve(cwd, String(f.brand ?? BRAND_FILE)), "utf8"));
    data = f.data ? JSON.parse(readFileSync(path.resolve(cwd, String(f.data)), "utf8")) : {};
  } catch (e) {
    console.log(`render: cannot read brand or data file (${String(e.message).split("\n")[0]}).`);
    process.exit(2);
  }
  const format = f.format === "jpg" ? "jpg" : "png";
  let html;
  try {
    html = buildHtml({ template: String(f.template), brand, data, cwd });
  } catch (e) {
    console.log(`render: ${e.message}`);
    process.exit(1);
  }
  const jobs = [];
  if (f.preset) {
    const names = resolvePresets(f.preset);
    for (const n of names) {
      const p = PRESETS[n];
      jobs.push({
        w: p.w,
        h: p.h,
        scale: p.scale,
        dpi: p.dpi > 72 ? p.dpi : null,
        out:
          names.length > 1 || !/\.(png|jpg)$/.test(String(f.out))
            ? path.join(path.resolve(cwd, String(f.out)), `${f.template}-${n}.${format}`)
            : path.resolve(cwd, String(f.out)),
      });
    }
  } else {
    const { w, h } = parseSize(String(f.size));
    jobs.push({
      w,
      h,
      scale: Number(f.scale ?? 1),
      dpi: f.dpi ? Number(f.dpi) : null,
      out: path.resolve(cwd, String(f.out)),
    });
  }
  const pw = await loadPlaywright(cwd);
  if (!pw) {
    console.log(
      "render: Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium",
    );
    process.exit(1);
  }
  let browser;
  try {
    browser = await pw.chromium.launch();
  } catch (e) {
    console.log("render: could not start a browser. Run: npx playwright install chromium");
    console.log(`  (${String(e.message).split("\n")[0]})`);
    process.exit(1);
  }
  const written = [];
  for (const j of jobs) {
    const ctx = await browser.newContext({ deviceScaleFactor: j.scale });
    const page = await ctx.newPage();
    await renderToFile({
      page,
      html,
      width: Math.round(j.w / j.scale),
      height: Math.round(j.h / j.scale),
      format,
      quality: 95,
      out: j.out,
      dpi: j.dpi,
    });
    await ctx.close();
    written.push(`${path.relative(cwd, j.out)} (${j.w}x${j.h}${j.dpi ? `, ${j.dpi} dpi` : ""})`);
  }
  await browser.close();
  if (data.alt)
    for (const j of jobs)
      writeFileSync(j.out.replace(/\.(png|jpg)$/, "") + ".alt.txt", String(data.alt) + "\n");
  console.log(`render: wrote ${written.length} file${written.length === 1 ? "" : "s"}`);
  for (const w of written.slice(0, 30)) console.log(`  ${w}`);
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
