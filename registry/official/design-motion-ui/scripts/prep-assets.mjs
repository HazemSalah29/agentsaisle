// Prepare film cut-outs from a photo and a subject mask: clean edge, main subject only, cropped borders feathered.
// Optionally lift a floating part (an emblem, a prop) out of the photo and fill the hole it leaves.
//   node prep-assets.mjs --photo thor.jpg --mask thor-mask.png --name thor --out public/film [--fade 30,12,90]
//        [--float-mask emblem-mask.png --float-name emblem --fill "#3cdc64"] [--erode 0.6]
// Writes <name>-cut.png (and <float-name>.png) and prints the float's box for the film config.
// Needs ffmpeg and ffprobe on PATH (used to read and write images). No network. Arguments never go through a shell.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  bbox,
  blur,
  cleanMask,
  crop,
  dilate,
  edgeFade,
  glow,
  hexToRgb,
  inpaint,
  keepLargest,
  withAlpha,
} from "./_prep.mjs";

export function parseArgs(argv) {
  const o = { fade: [0, 0, 0], erode: 0.6, out: ".", name: "subject", floatName: "part" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--photo") o.photo = argv[++i];
    else if (a === "--mask") o.mask = argv[++i];
    else if (a === "--name") o.name = argv[++i];
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--fade") o.fade = String(argv[++i]).split(",").map(Number);
    else if (a === "--erode") o.erode = Number(argv[++i]);
    else if (a === "--float-mask") o.floatMask = argv[++i];
    else if (a === "--float-name") o.floatName = argv[++i];
    else if (a === "--fill") o.fill = argv[++i];
    else throw new Error(`unknown argument ${a}`);
  }
  if (!o.photo || !o.mask) throw new Error("needs --photo and --mask");
  if (o.fade.length !== 3 || o.fade.some((n) => !Number.isFinite(n) || n < 0))
    throw new Error("--fade must be three numbers: left,right,bottom");
  if (!(o.erode >= 0 && o.erode < 1))
    throw new Error("--erode must be from 0 up to (not including) 1");
  for (const f of [o.photo, o.mask, o.floatMask].filter(Boolean))
    if (!existsSync(f)) throw new Error(`${f} not found`);
  if (!/^[\w.-]+$/.test(o.name) || !/^[\w.-]+$/.test(o.floatName))
    throw new Error("names may only contain letters, digits, dot, dash and underscore");
  if (o.fill) hexToRgb(o.fill);
  return o;
}

function size(file) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height",
      "-of",
      "csv=p=0",
      file,
    ],
    { encoding: "utf8" },
  );
  const [w, h] = out.trim().split(",").map(Number);
  return { w, h };
}
const readRgba = (file, w, h) =>
  new Uint8ClampedArray(
    execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-i",
        file,
        "-vf",
        `scale=${w}:${h}`,
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-",
      ],
      { maxBuffer: w * h * 4 + 1024 },
    ),
  );
const writePng = (rgba, w, h, file) => {
  mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgba",
      "-s",
      `${w}x${h}`,
      "-i",
      "-",
      "-frames:v",
      "1",
      "-update",
      "1",
      file,
    ],
    { input: Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength) },
  );
};
const grayOf = (rgba) =>
  Float32Array.from({ length: rgba.length / 4 }, (_, i) => rgba[i * 4] / 255);

export function run(argv) {
  const o = parseArgs(argv);
  const { w, h } = size(o.photo);
  const photo = readRgba(o.photo, w, h);
  const out = [];
  let subject = keepLargest(cleanMask(grayOf(readRgba(o.mask, w, h)), w, h, o.erode), w, h);
  let pixels = photo;
  let box = null;
  if (o.floatMask) {
    const fm = cleanMask(grayOf(readRgba(o.floatMask, w, h)), w, h, 0.5);
    box = bbox(fm, w, h);
    if (!box) throw new Error("the float mask is empty");
    const part = withAlpha(photo, blur(fm, w, h, 1, 1));
    const partBox = [
      Math.max(0, box[0] - 4),
      Math.max(0, box[1] - 4),
      Math.min(w - box[0] + 4, box[2] + 8),
      Math.min(h - box[1] + 4, box[3] + 8),
    ];
    writePng(
      crop(part, w, partBox),
      partBox[2],
      partBox[3],
      path.join(o.out, `${o.floatName}.png`),
    );
    // the hole: dilate so no rim of the part is left behind, fill it, then paint the light that was behind it
    pixels = inpaint(new Uint8ClampedArray(photo), dilate(fm, w, h, 5), w, h);
    if (o.fill) {
      const r = Math.max(box[2], box[3]) / 2;
      glow(pixels, w, h, box[0] + box[2] / 2, box[1] + box[3] / 2, r * 1.05, hexToRgb(o.fill));
    }
    box = partBox;
    out.push(`float: ${o.floatName}.png  box [${partBox.join(", ")}]`);
  }
  subject = edgeFade(subject, w, h, o.fade[0], o.fade[1], o.fade[2]);
  writePng(withAlpha(pixels, subject), w, h, path.join(o.out, `${o.name}-cut.png`));
  out.unshift(`cut-out: ${o.name}-cut.png  size [${w}, ${h}]`);
  return { code: 0, out, size: [w, h], box };
}

function main() {
  try {
    const r = run(process.argv.slice(2));
    console.log(r.out.join("\n"));
  } catch (e) {
    console.error(
      `prep-assets: ${e.code === "ENOENT" ? "ffmpeg/ffprobe not installed (brew install ffmpeg)" : e.message}`,
    );
    process.exit(2);
  }
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
