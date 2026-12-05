#!/usr/bin/env node
// Opens pages of a LOCAL dev server in headless Chrome at several widths and reports visual bugs:
// horizontal scroll, elements past the screen edge, broken images, a missing h1, console and page errors,
// failed requests. It only talks to localhost, never runs project code outside the browser page, and
// needs Playwright with a browser installed in the project (it asks nothing to be installed).
// Usage: node check-page.mjs --url http://localhost:3000 [--routes /,/about | --sitemap]
//        [--widths 1440,390] [--ignore regex] [--max 40] [--cwd project-dir]
import { realpathSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_LINES = 40;
export const DEFAULT_WIDTHS = [1440, 390];
export const DEFAULT_IGNORE = "/_vercel/|favicon\\.ico";

export function parseArgs(argv) {
  const get = (flag, fallback) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : fallback);
  const widths = String(get("--widths", DEFAULT_WIDTHS.join(",")))
    .split(",")
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 200 && n <= 4000);
  return {
    url: String(get("--url", "http://localhost:3000")).replace(/\/$/, ""),
    routes: get("--routes", "") ? String(get("--routes", "")).split(",") : null,
    sitemap: argv.includes("--sitemap"),
    widths: widths.length ? widths : DEFAULT_WIDTHS,
    ignore: new RegExp(String(get("--ignore", DEFAULT_IGNORE))),
    max: Number(get("--max", MAX_LINES)) || MAX_LINES,
    cwd: path.resolve(String(get("--cwd", process.cwd()))),
  };
}

/** Only local servers are allowed: a checker that visits arbitrary sites would be a crawler. */
export function isLocalUrl(url) {
  try {
    const u = new URL(url);
    return (
      (u.protocol === "http:" || u.protocol === "https:") &&
      ["localhost", "127.0.0.1", "[::1]", "::1"].includes(u.hostname)
    );
  } catch {
    return false;
  }
}

/** Paths from a sitemap.xml, moved onto the local base URL (sitemaps often name the production host). */
export function routesFromSitemap(xml) {
  const paths = [];
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    try {
      paths.push(new URL(m[1]).pathname || "/");
    } catch {
      /* skip a malformed entry */
    }
  }
  return [...new Set(paths)];
}

/** Runs inside the page. Plain function so it can be serialised by Playwright. */
export function inspectPage() {
  const W = document.documentElement.clientWidth;
  const past = [];
  for (const el of document.querySelectorAll("body *")) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 || b.height === 0) continue;
    const cs = document.defaultView.getComputedStyle(el);
    if (cs.position === "fixed" || cs.visibility === "hidden" || cs.display === "none") continue;
    if (b.right <= W + 1 && b.left >= -1) continue;
    // Content inside a scrolling box (code blocks, tables, carousels) may extend on purpose.
    let scroller = false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = document.defaultView.getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(o.overflowX)) {
        scroller = true;
        break;
      }
    }
    if (!scroller)
      past.push(
        `${el.tagName.toLowerCase()}${el.className ? "." + String(el.className).trim().split(/\s+/)[0] : ""} (right ${Math.round(b.right)})`,
      );
  }
  const images = [...document.images]
    .filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute("src"))
    .map((i) => i.getAttribute("src").slice(-60));
  return {
    scrollWidth: document.documentElement.scrollWidth,
    width: W,
    past: past.slice(0, 3),
    pastCount: past.length,
    images,
    noH1: !document.querySelector("h1"),
  };
}

/** Turn one page inspection into findings. Pure, so it is tested without a browser. */
export function findings(route, width, r, errors) {
  const out = [];
  const at = `${route} @${width}`;
  if (r.scrollWidth > r.width)
    out.push(
      `${at}: horizontal scroll (${r.scrollWidth} > ${r.width}); e.g. ${r.past[0] ?? "unknown element"}`,
    );
  else if (r.pastCount)
    out.push(`${at}: ${r.pastCount} element(s) past the edge; e.g. ${r.past[0]}`);
  if (r.images.length) out.push(`${at}: broken image ${r.images.join(", ")}`);
  if (r.noH1) out.push(`${at}: no h1`);
  for (const e of errors) out.push(`${at}: ${e}`);
  return out;
}

export function format(list, pages, max = MAX_LINES) {
  const head = `${pages} page view(s) checked`;
  if (!list.length) return `${head}: no visual bugs found`;
  const room = Math.max(1, max - 2);
  const lines = [`${head}: ${list.length} finding(s)`, ...list.slice(0, room)];
  if (list.length > room) lines.push(`... ${list.length - room} more`);
  return lines.join("\n");
}

/** GET a text file from the (already checked) local server. */
function getText(url) {
  return new Promise((resolve, reject) => {
    const get = url.startsWith("https:") ? https.get : http.get;
    get(url, (res) => {
      if ((res.statusCode ?? 500) >= 400) return reject(new Error(`HTTP ${res.statusCode}`));
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (data += c));
      res.on("end", () => resolve(data));
    }).on("error", reject);
  });
}

function loadPlaywright(cwd) {
  const req = createRequire(path.join(cwd, "package.json"));
  for (const name of ["playwright", "@playwright/test", "playwright-core"]) {
    try {
      return req(name);
    } catch {
      /* try the next package name */
    }
  }
  return null;
}

export async function run(opts) {
  if (!isLocalUrl(opts.url))
    return {
      code: 2,
      text: "Refused: only localhost URLs are allowed. Start the dev server and use http://localhost:<port>.",
    };
  const pw = loadPlaywright(opts.cwd);
  if (!pw)
    return {
      code: 2,
      text: "Playwright is not installed in this project. Ask the user before adding it (npm i -D playwright, then npx playwright install chromium).",
    };
  let routes = opts.routes ?? ["/"];
  if (opts.sitemap) {
    try {
      routes = routesFromSitemap(await getText(opts.url + "/sitemap.xml"));
    } catch {
      return { code: 2, text: `Could not read ${opts.url}/sitemap.xml. Is the server running?` };
    }
  }
  let browser;
  try {
    browser = await pw.chromium.launch();
  } catch (e) {
    return {
      code: 2,
      text: `Could not start Chromium (${String(e.message).split("\n")[0]}). Try: npx playwright install chromium`,
    };
  }
  const list = [];
  let pages = 0;
  try {
    for (const route of routes)
      for (const width of opts.widths) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        const errors = new Set();
        page.on("pageerror", (e) => errors.add(`page error: ${e.message.slice(0, 90)}`));
        page.on("console", (m) => {
          const loc = m.location().url ?? "";
          if (m.type() === "error" && !opts.ignore.test(loc))
            errors.add(`console error: ${m.text().slice(0, 90)}`);
        });
        page.on("response", (r) => {
          if (r.status() >= 400 && !opts.ignore.test(r.url()))
            errors.add(`http ${r.status()} ${r.url().slice(0, 80)}`);
        });
        try {
          await page.goto(opts.url + route, { waitUntil: "load", timeout: 20000 });
          await page.waitForTimeout(400);
          list.push(...findings(route, width, await page.evaluate(inspectPage), [...errors]));
        } catch (e) {
          list.push(
            `${route} @${width}: did not load (${String(e.message).split("\n")[0].slice(0, 70)})`,
          );
        }
        pages++;
        await page.close();
      }
  } finally {
    await browser.close();
  }
  // The console "Failed to load resource" line repeats every http finding; keep the http line only.
  const deduped = list.filter((l) => !/console error: Failed to load resource/.test(l));
  return { code: deduped.length ? 1 : 0, text: format(deduped, pages, opts.max) };
}

const entry = process.argv[1] ? pathToFileURL(realpathSync(process.argv[1])).href : "";
if (import.meta.url === entry) {
  const r = await run(parseArgs(process.argv.slice(2)));
  console.log(r.text);
  process.exitCode = r.code;
}
