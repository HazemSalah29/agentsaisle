// Render the motion sampler to an mp4, frame by frame. Used to make the skill's own demo video; it also shows how to
// capture any page that exposes window.__seek(ms) and window.__duration.
//   node render-demo.mjs [--html assets/demo/sampler.html] [--out preview/demo.mp4] [--fps 30] [--poster preview/poster.jpg]
// Needs Playwright (npm i -D playwright, npx playwright install chromium) and ffmpeg on PATH. No network.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export function parseArgs(argv) {
  const o = {
    html: path.join(here, "..", "assets", "demo", "sampler.html"),
    out: "demo.mp4",
    fps: 30,
    poster: null,
    cwd: process.cwd(),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--html") o.html = argv[++i];
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--fps") o.fps = Number(argv[++i]);
    else if (a === "--poster") o.poster = argv[++i];
    else if (a === "--cwd") o.cwd = argv[++i];
    else throw new Error(`unknown argument ${a}`);
  }
  if (!Number.isInteger(o.fps) || o.fps < 1 || o.fps > 60)
    throw new Error("--fps must be a whole number from 1 to 60");
  return o;
}

/** Frame times in ms for a duration and fps. */
export function frameTimes(durationMs, fps) {
  const n = Math.round((durationMs / 1000) * fps);
  return Array.from({ length: n }, (_, i) => Math.round((i * 1000) / fps));
}

async function loadPlaywright(cwd) {
  for (const name of ["playwright", "@playwright/test"]) {
    try {
      const resolved = createRequire(path.join(cwd, "noop.js")).resolve(name);
      const mod = await import(pathToFileURL(resolved).href);
      const chromium = mod.chromium ?? mod.default?.chromium;
      if (chromium) return chromium;
    } catch {
      /* try the next name */
    }
  }
  return null;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (spawnSync("ffmpeg", ["-version"]).status !== 0) {
    console.error(
      "render-demo: ffmpeg is not installed. Install it (brew install ffmpeg) and run again.",
    );
    process.exit(2);
  }
  const chromium = await loadPlaywright(o.cwd);
  if (!chromium) {
    console.error(
      "render-demo: Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium",
    );
    process.exit(2);
  }
  const browser = await chromium.launch().catch(() => null);
  if (!browser) {
    console.error("render-demo: could not start a browser. Run: npx playwright install chromium");
    process.exit(2);
  }
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.goto(pathToFileURL(path.resolve(o.html)).href);
  const duration = await page.evaluate(() => window.__duration);
  if (!Number.isFinite(duration)) {
    console.error("render-demo: the page must define window.__duration (ms) and window.__seek(ms)");
    process.exit(2);
  }
  const ff = spawn(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      String(o.fps),
      "-i",
      "-",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "20",
      "-movflags",
      "+faststart",
      path.resolve(o.out),
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const done = new Promise((res) => ff.on("close", res));
  const times = frameTimes(duration, o.fps);
  for (const t of times) {
    await page.evaluate((ms) => window.__seek(ms), t);
    ff.stdin.write(await page.screenshot({ type: "png" }));
  }
  ff.stdin.end();
  const code = await done;
  if (o.poster) {
    await page.evaluate((ms) => window.__seek(ms), Math.min(7400, duration - 1));
    await page.screenshot({ path: path.resolve(o.poster), type: "jpeg", quality: 88 });
  }
  await browser.close();
  console.log(`render-demo: ${times.length} frames at ${o.fps} fps -> ${o.out}`);
  process.exit(code === 0 ? 0 : 2);
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main().catch((e) => {
    console.error(`render-demo: ${e.message}`);
    process.exit(2);
  });
