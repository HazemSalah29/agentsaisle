// Turn a photo plus a subject mask into a transparent PNG, feathering the borders where the photo is cropped.
//   node cutout.mjs --image thor.jpg --mask thor-mask.png --out thor-cut.png [--fade 30,12,90]
// --fade is left,right,bottom in pixels. Needs ffmpeg on PATH. No network; arguments go straight to ffmpeg (no shell).
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { cutoutArgs } from "./_film.mjs";

export function parseArgs(argv) {
  const o = { fade: [0, 0, 0] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--image") o.image = argv[++i];
    else if (a === "--mask") o.mask = argv[++i];
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--fade") o.fade = String(argv[++i]).split(",").map(Number);
    else throw new Error(`unknown argument ${a}`);
  }
  if (!o.image || !o.mask || !o.out) throw new Error("needs --image, --mask and --out");
  if (o.fade.length !== 3 || o.fade.some((n) => !Number.isFinite(n) || n < 0))
    throw new Error("--fade must be three numbers: left,right,bottom");
  for (const f of [o.image, o.mask]) if (!existsSync(f)) throw new Error(`${f} not found`);
  return o;
}

function main() {
  try {
    const o = parseArgs(process.argv.slice(2));
    execFileSync("ffmpeg", cutoutArgs(o), { stdio: "inherit" });
    console.log(`cutout: wrote ${o.out}`);
  } catch (e) {
    console.error(
      `cutout: ${e.code === "ENOENT" ? "ffmpeg is not installed (brew install ffmpeg)" : e.message}`,
    );
    process.exit(2);
  }
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
