// Shared helpers for video-reanimate: argument parsing, the ffmpeg frame reader and the entry-point guard.
// Runs only ffmpeg and ffprobe with fixed argument lists (no shell). Never touches the network.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const MAX_LINES = 40;

/** True when this module is the process entry point, even through a symlinked folder. */
export const isEntry = (metaUrl) =>
  Boolean(process.argv[1]) && metaUrl === pathToFileURL(realpathSync(process.argv[1])).href;

/** Minimal flag parser: --flag, --key value, --key=value; everything else is positional. */
export function parseArgs(argv, { booleans = [], strings = [] } = {}) {
  const flags = {};
  const positional = [];
  for (let k = 0; k < argv.length; k++) {
    const a = argv[k];
    if (!a.startsWith("--")) {
      positional.push(a);
      continue;
    }
    const [name, inline] = a.slice(2).split(/=(.*)/s);
    if (booleans.includes(name)) flags[name] = true;
    else if (strings.includes(name)) flags[name] = inline ?? argv[++k];
    else throw new Error(`Unknown option --${name}`);
  }
  return { flags, positional };
}

/** Print at most `max` lines and say how many were left out. */
export function capLines(lines, max = MAX_LINES) {
  if (lines.length <= max) return lines.join("\n");
  return [...lines.slice(0, max - 1), `... ${lines.length - max + 1} more`].join("\n");
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 512 * 1024 * 1024, ...opts });
  if (r.error?.code === "ENOENT")
    throw new Error(`${cmd} is not installed. Run video-core's doctor.mjs for the install line.`);
  if (r.status !== 0)
    throw new Error(
      `${cmd} failed: ${String(r.stderr || "")
        .trim()
        .split("\n")
        .slice(-2)
        .join(" ")}`,
    );
  return r;
}

/** Width, height, fps and seconds of a video or gif. */
export function probe(file) {
  const r = run("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height,r_frame_rate,duration:format=duration",
    "-of",
    "json",
    file,
  ]);
  const j = JSON.parse(String(r.stdout));
  const s = j.streams?.[0];
  if (!s) throw new Error(`${file} has no video stream.`);
  const [n, d] = String(s.r_frame_rate).split("/").map(Number);
  return {
    width: s.width,
    height: s.height,
    fps: d ? n / d : n,
    seconds: Number(s.duration ?? j.format?.duration ?? 0),
  };
}

/** Thumbnail size that keeps the aspect ratio with the long side at `long` pixels. */
export function thumbSize(width, height, long = 96) {
  const k = long / Math.max(width, height);
  return { w: Math.max(8, Math.round(width * k)), h: Math.max(8, Math.round(height * k)) };
}

/**
 * Read a video as small grey frames at a fixed rate. `start` and `end` are seconds (optional), `crop` is
 * `w:h:x:y` in source pixels (optional), `size` forces the thumbnail size so two videos are comparable.
 */
export function readFrames(file, { fps = 30, start, end, crop, size } = {}) {
  const info = probe(file);
  const { w, h } =
    size ??
    thumbSize(
      crop ? Number(crop.split(":")[0]) : info.width,
      crop ? Number(crop.split(":")[1]) : info.height,
    );
  const args = ["-v", "error"];
  if (start !== undefined) args.push("-ss", String(start));
  if (end !== undefined) args.push("-to", String(end));
  args.push("-i", file);
  const vf = [
    crop ? `crop=${crop}` : null,
    `fps=${fps}`,
    `scale=${w}:${h}:flags=area`,
    "format=gray",
  ].filter(Boolean);
  args.push("-vf", vf.join(","), "-f", "rawvideo", "-");
  const r = run("ffmpeg", args);
  const buf = r.stdout;
  const per = w * h;
  const frames = [];
  for (let o = 0; o + per <= buf.length; o += per)
    frames.push(new Uint8Array(buf.subarray(o, o + per)));
  return { frames, w, h, fps, info };
}
