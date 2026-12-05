#!/usr/bin/env node
// /video-music: composes an original score as a WAV file from a mood, a key, a tempo and the length of each scene.
// Deterministic (the same options give the same bytes), no network, no samples, no dependencies. It writes a file only
// when --out is given, and never overwrites one without --force.
// Usage: node compose.mjs --mood calm --sections 6,10:0.9,8:0.4 --out score.wav
//        node compose.mjs --mood epic --seconds 40 --check        (prints length, peak and a fingerprint, writes nothing)
//        node compose.mjs --moods                                  (lists the moods)
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  MOODS,
  MOOD_NAMES,
  RATE,
  arcSections,
  compose,
  hash,
  normalize,
  peakDb,
  plan,
  wav,
} from "../assets/score.mjs";
import { capLines, isEntry, parseArgs } from "./_lib.mjs";

const USAGE = `Usage: compose.mjs [--mood ${MOOD_NAMES.join("|")}] [--key C] [--bpm 50-200] [--seed N]
                   (--seconds N | --sections 6,10:0.9,8:0.4 | --arc 6,10,8) [--out score.wav [--force]] [--check] [--moods]
  --sections is a list of scene lengths in seconds, each optionally followed by :energy (0 bare to 1 full).
  --arc takes plain scene lengths and gives them an energy arc (quiet start, peak near the end, easy finish).`;

/** "6,10:0.9" to [6, {seconds: 10, energy: 0.9}]; throws on anything else. */
export function parseSections(text) {
  return String(text)
    .split(",")
    .map((part) => {
      const [s, e] = part.trim().split(":");
      const seconds = Number(s);
      if (!Number.isFinite(seconds) || s.trim() === "")
        throw new Error(`sections: "${part}" is not seconds[:energy]`);
      if (e === undefined) return seconds;
      const energy = Number(e);
      if (!Number.isFinite(energy) || e.trim() === "")
        throw new Error(`sections: "${part}" has no energy number`);
      return { seconds, energy };
    });
}

export function run(argv, cwd = process.cwd()) {
  let parsed;
  try {
    parsed = parseArgs(argv, {
      booleans: ["check", "force", "moods", "help"],
      strings: ["mood", "key", "bpm", "seed", "seconds", "sections", "arc", "out"],
    });
  } catch (e) {
    return { code: 2, text: `${e.message}\n${USAGE}` };
  }
  const f = parsed.flags;
  if (f.help) return { code: 0, text: USAGE };
  if (f.moods) {
    const lines = MOOD_NAMES.map(
      (n) => `${n.padEnd(8)} ${MOODS[n].bpm} bpm, ${MOODS[n].key}  ${MOODS[n].about}`,
    );
    return { code: 0, text: capLines(lines, `${MOOD_NAMES.length} moods`) };
  }
  let opts;
  try {
    opts = { mood: f.mood, key: f.key };
    if (f.bpm !== undefined) opts.bpm = Number(f.bpm);
    if (f.seed !== undefined) opts.seed = Number(f.seed);
    if (f.sections !== undefined && f.arc !== undefined)
      throw new Error("give --sections or --arc, not both");
    if (f.sections !== undefined) opts.sections = parseSections(f.sections);
    else if (f.arc !== undefined) {
      const lengths = parseSections(f.arc);
      if (lengths.some((x) => typeof x !== "number"))
        throw new Error("arc: plain seconds only, such as 6,10,8");
      opts.sections = arcSections(lengths);
    } else if (f.seconds !== undefined) opts.seconds = Number(f.seconds);
    else throw new Error("give --seconds, --sections or --arc");
    if (opts.mood === undefined) delete opts.mood;
    if (opts.key === undefined) delete opts.key;
    normalize(opts);
  } catch (e) {
    return { code: 2, text: `${e.message}\n${USAGE}` };
  }
  if (!f.out && !f.check)
    return { code: 2, text: `give --out score.wav to write the file, or --check\n${USAGE}` };
  let target = null;
  if (f.out) {
    if (!/\.wav$/i.test(f.out)) return { code: 2, text: "out: the file name must end in .wav" };
    target = path.resolve(cwd, f.out);
    if (existsSync(target) && !f.force)
      return { code: 2, text: `${f.out} exists; add --force to replace it` };
  }
  const samples = compose(opts);
  const p = plan(opts);
  const lines = [
    `mood ${p.mood}, ${p.bpm} bpm, ${p.bars} bars, ${p.sections.length} section(s)`,
    `length ${(samples.length / RATE).toFixed(2)} s, peak ${peakDb(samples).toFixed(1)} dBFS, fingerprint ${hash(samples)}`,
    ...p.sections.map(
      (s, i) => `section ${i + 1}: ${s.start.toFixed(1)}-${s.end.toFixed(1)} s, energy ${s.energy}`,
    ),
  ];
  if (target) {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, wav(samples));
    lines.push(`wrote ${f.out}`);
  }
  return { code: 0, text: capLines(lines.slice(0, -1), lines[lines.length - 1]) };
}

function main() {
  const { code, text } = run(process.argv.slice(2));
  (code === 0 ? console.log : console.error)(text);
  process.exitCode = code;
}

if (isEntry(import.meta.url)) main();
