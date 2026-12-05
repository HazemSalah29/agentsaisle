// An original score composed from maths: no samples, no recordings, no licence to track, no network.
// compose() is a pure function of its options: the same mood, key, bpm, sections and seed always give the same bytes.
// Voices: pad, bass, a seeded melody (a short motif that comes back in every section), soft percussion and risers.
// Mono, 16-bit, 48 kHz, peak at about -6 dBFS, faded in and out. Written for this repository; it copies no tune.

import { Buffer } from "node:buffer";

export const RATE = 48000;
export const MAX_SECONDS = 300;
export const MAX_SECTIONS = 64;

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const NOTE_NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * One row per mood. `prog` is the chord progression as scale degrees (one chord per bar), `mask` marks which of the
 * eight eighth-note slots in a bar may carry a melody note, `voice` is the melody sound.
 */
export const MOODS = Object.freeze({
  calm: {
    about: "slow, soft, open: a quiet room",
    mode: MAJOR,
    key: "D",
    bpm: 72,
    prog: [0, 5, 3, 4],
    mask: [1, 0, 0, 0, 1, 0, 0, 0],
    voice: "bell",
    drums: "none",
    pad: 1,
    bass: 0.6,
  },
  warm: {
    about: "friendly, gentle pulse: a product you like",
    mode: MAJOR,
    key: "F",
    bpm: 92,
    prog: [0, 3, 4, 0],
    mask: [1, 0, 0, 1, 1, 0, 1, 0],
    voice: "bell",
    drums: "shaker",
    pad: 0.9,
    bass: 0.8,
  },
  bright: {
    about: "light, forward, optimistic: a launch",
    mode: MAJOR,
    key: "G",
    bpm: 112,
    prog: [0, 4, 5, 3],
    mask: [1, 0, 1, 1, 1, 0, 1, 1],
    voice: "pluck",
    drums: "beat",
    pad: 0.7,
    bass: 0.9,
  },
  tense: {
    about: "dark, watchful, a held breath: a problem or a warning",
    mode: MINOR,
    key: "E",
    bpm: 96,
    prog: [0, 5, 2, 6],
    mask: [1, 0, 0, 1, 0, 0, 1, 0],
    voice: "pluck",
    drums: "pulse",
    pad: 1,
    bass: 1,
  },
  epic: {
    about: "wide and rising, big hits at the turns: a reveal",
    mode: MINOR,
    key: "D",
    bpm: 88,
    prog: [0, 5, 2, 6],
    mask: [1, 0, 0, 0, 1, 0, 0, 1],
    voice: "bell",
    drums: "taiko",
    pad: 1.1,
    bass: 1,
  },
  playful: {
    about: "bouncy and short-noted: something fun",
    mode: MAJOR,
    key: "C",
    bpm: 124,
    prog: [0, 4, 0, 3],
    mask: [1, 0, 1, 0, 1, 1, 0, 1],
    voice: "pluck",
    drums: "beat",
    pad: 0.5,
    bass: 0.9,
  },
});
export const MOOD_NAMES = Object.keys(MOODS);

const clamp = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const TAU = Math.PI * 2;

/** A repeatable noise source in [-1, 1) (a small linear congruential generator). */
function noise(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}
/** A repeatable uniform source in [0, 1). */
function uniform(seed) {
  const n = noise(seed);
  return () => (n() + 1) / 2;
}

/** "C", "F#", "Bb" (case does not matter for the letter) to a pitch class 0 to 11, or null. */
export function parseKey(text) {
  const m = /^([A-Ga-g])([#b]?)$/.exec(String(text ?? "").trim());
  if (!m) return null;
  const base = NOTE_NAMES[m[1].toUpperCase()];
  return (base + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
}

/** Scale degree (may be negative or above 6) to semitones above the tonic. */
function degreeSemis(mode, degree) {
  const oct = Math.floor(degree / 7);
  return mode[((degree % 7) + 7) % 7] + 12 * oct;
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Check the options and fill the defaults. Throws an Error whose message names the bad option.
 * `sections` is a list of seconds (numbers) or `{ seconds, energy }`; energy is 0 (bare) to 1 (full), default 0.6.
 */
export function normalize(opts = {}) {
  const mood = opts.mood ?? "warm";
  const row = MOODS[mood];
  if (!row) throw new Error(`mood: one of ${MOOD_NAMES.join(", ")}`);
  const key = opts.key === undefined ? row.key : opts.key;
  const root = parseKey(key);
  if (root === null) throw new Error("key: a note such as C, F# or Bb");
  const bpm = opts.bpm === undefined ? row.bpm : Number(opts.bpm);
  if (!(bpm >= 50 && bpm <= 200)) throw new Error("bpm: 50 to 200");
  const seed = opts.seed === undefined ? 7 : Number(opts.seed);
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295)
    throw new Error("seed: a whole number up to 4294967295");
  let sections;
  if (opts.sections === undefined) {
    const s = Number(opts.seconds);
    if (!(s >= 1 && s <= MAX_SECONDS)) throw new Error(`seconds: 1 to ${MAX_SECONDS}`);
    sections = [{ seconds: s, energy: 0.6 }];
  } else {
    if (
      !Array.isArray(opts.sections) ||
      opts.sections.length < 1 ||
      opts.sections.length > MAX_SECTIONS
    )
      throw new Error(`sections: 1 to ${MAX_SECTIONS} sections`);
    sections = opts.sections.map((s, i) => {
      const seconds = typeof s === "number" ? s : s?.seconds;
      const energy = typeof s === "number" ? 0.6 : (s?.energy ?? 0.6);
      if (!(seconds >= 1 && seconds <= MAX_SECONDS))
        throw new Error(`sections[${i}].seconds: 1 to ${MAX_SECONDS}`);
      if (!(energy >= 0 && energy <= 1)) throw new Error(`sections[${i}].energy: 0 to 1`);
      return { seconds, energy };
    });
  }
  const total = sections.reduce((a, s) => a + s.seconds, 0);
  if (total > MAX_SECONDS) throw new Error(`sections: at most ${MAX_SECONDS} seconds in all`);
  return { mood, row, root, bpm, seed, sections, total };
}

/**
 * One section per scene with an energy arc: quiet under the hook, building to the biggest section about 70% of the
 * way through, easing off at the end. `seconds` is the list of scene lengths.
 */
export function arcSections(seconds) {
  const n = seconds.length;
  return seconds.map((s, i) => {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const energy = u <= 0.7 ? 0.3 + 0.6 * (u / 0.7) : 0.9 - 0.5 * ((u - 0.7) / 0.3);
    return { seconds: s, energy: Math.round(energy * 100) / 100 };
  });
}

/** The musical plan without any audio: chords per bar and where each section sits. Cheap, for tests and `--check`. */
export function plan(opts) {
  const { mood, row, root, bpm, sections, total } = normalize(opts);
  const bar = (60 / bpm) * 4;
  const bars = Math.ceil(total / bar);
  const chords = Array.from({ length: bars }, (_, b) => row.prog[b % row.prog.length]);
  let at = 0;
  const marks = sections.map((s) => {
    const r = { start: at, end: at + s.seconds, energy: s.energy };
    at += s.seconds;
    return r;
  });
  return { mood, key: root, bpm, bar, bars, chords, sections: marks, total };
}

// ---- voices: each adds one note into the buffer -------------------------------------------------------------------

function put(buf, start, samples) {
  const from = Math.round(start * RATE);
  for (let i = 0; i < samples.length; i++) {
    const j = from + i;
    if (j >= buf.length) break;
    if (j >= 0) buf[j] += samples[i];
  }
}
const frames = (s) => Math.max(1, Math.round(s * RATE));

function padNote(f, dur, vel, bright) {
  const n = frames(dur);
  const out = new Float32Array(n);
  const a = Math.min(0.5, dur / 3);
  const r = Math.min(0.7, dur / 3);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / a) * Math.min(1, (dur - t) / r);
    let s = 0;
    for (const d of [0.9975, 1.0025]) {
      const w = TAU * f * d * t;
      s += Math.sin(w) + 0.45 * bright * Math.sin(2 * w) + 0.2 * bright * Math.sin(3 * w);
    }
    out[i] = s * 0.5 * env * vel;
  }
  return out;
}
function bassNote(f, dur, vel) {
  const n = frames(dur);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.012) * Math.exp(-t * 2.2) * Math.min(1, (dur - t) / 0.06);
    out[i] = (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t)) * env * vel;
  }
  return out;
}
function pluckNote(f, vel) {
  const n = frames(0.55);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 7.5);
    out[i] =
      (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * 2 * f * t) + 0.15 * Math.sin(TAU * 3 * f * t)) *
      env *
      vel;
  }
  return out;
}
function bellNote(f, vel) {
  const n = frames(1.8);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.003);
    const s =
      Math.sin(TAU * f * t) * Math.exp(-t * 2.6) +
      0.4 * Math.sin(TAU * f * 2.756 * t) * Math.exp(-t * 4.8) +
      0.18 * Math.sin(TAU * f * 5.404 * t) * Math.exp(-t * 8);
    out[i] = s * env * vel;
  }
  return out;
}
function kickHit(vel) {
  const n = frames(0.4);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    ph += (TAU * (45 + 90 * Math.exp(-t * 30))) / RATE;
    out[i] = Math.sin(ph) * Math.exp(-t * 9) * vel;
  }
  return out;
}
function taikoHit(vel, rnd) {
  const n = frames(1.3);
  const out = new Float32Array(n);
  let ph = 0;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    ph += (TAU * (46 + 60 * Math.exp(-t * 11))) / RATE;
    lp += 0.2 * (rnd() - lp);
    out[i] = (Math.sin(ph) * Math.exp(-t * 3.4) + lp * Math.exp(-t * 40) * 0.5) * vel;
  }
  return out;
}
function hatHit(vel, rnd) {
  const n = frames(0.07);
  const out = new Float32Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const x = rnd();
    out[i] = (x - prev) * Math.exp((-i / RATE) * 70) * vel;
    prev = x;
  }
  return out;
}
function shakerHit(vel, rnd) {
  const n = frames(0.1);
  const out = new Float32Array(n);
  let prev = 0;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const x = rnd();
    lp += 0.5 * (x - prev - lp);
    prev = x;
    out[i] = lp * Math.min(1, i / 400) * Math.exp((-i / RATE) * 32) * vel;
  }
  return out;
}
function riserSweep(dur, vel, rnd) {
  const n = frames(dur);
  const out = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    lp += (0.01 + 0.4 * u * u) * (rnd() - lp);
    out[i] = lp * u * u * vel * 2.2;
  }
  return out;
}

// ---- composing -----------------------------------------------------------------------------------------------------

/**
 * Compose a score. Options: mood, key, bpm, seed, and either `seconds` (one section) or `sections`
 * (see `normalize`). Returns an Int16Array of 48 kHz mono samples.
 */
export function compose(opts = {}) {
  const { row, root, bpm, seed, sections, total } = normalize(opts);
  const rnd = uniform(seed * 2654435761);
  const hit = noise(seed ^ 0x9e3779b9);
  const beat = 60 / bpm;
  const bar = beat * 4;
  const eighth = beat / 2;
  const bars = Math.ceil(total / bar);
  const N = frames(total);
  const buf = new Float32Array(N);
  const energyAt = (t) => {
    let at = 0;
    for (const s of sections) {
      at += s.seconds;
      if (t < at) return s.energy;
    }
    return sections[sections.length - 1].energy;
  };
  const sectionIndexAt = (t) => {
    let at = 0;
    for (let i = 0; i < sections.length; i++) {
      at += sections[i].seconds;
      if (t < at) return i;
    }
    return sections.length - 1;
  };

  // The motif: four picks from the chord's tones (0 root, 1 third, 2 fifth, 3 octave), the same all through the piece.
  const motif = Array.from({ length: 4 }, (_, i) => (i === 0 ? 0 : Math.floor(rnd() * 4)));
  const chordTone = (chordRoot, k) => chordRoot + [0, 2, 4, 7][k];
  let last = 0;

  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    const e = energyAt(t0 + bar / 2);
    const chordRoot = row.prog[b % row.prog.length];
    const sec = sectionIndexAt(t0 + 0.001);
    const secStart = sections.slice(0, sec).reduce((a, s) => a + s.seconds, 0);
    const firstBarOfSection = t0 - secStart < bar - 1e-6;

    // pad: the chord's three tones, held the whole bar and a little over so bars join
    const padVel = (0.12 + 0.2 * e) * row.pad;
    for (const off of [0, 2, 4]) {
      const midi = 48 + root + degreeSemis(row.mode, chordRoot + off);
      put(buf, t0, padNote(hz(midi), bar * 1.06, padVel, 0.4 + 0.6 * e));
    }
    // bass: the chord root on beats 1 and 3 (beat 1 only when it is quiet)
    if (e > 0.12) {
      const midi = 36 + root + degreeSemis(row.mode, chordRoot);
      const v = (0.2 + 0.35 * e) * row.bass;
      put(buf, t0, bassNote(hz(midi), beat * 1.9, v));
      if (e > 0.4) put(buf, t0 + beat * 2, bassNote(hz(midi), beat * 1.9, v * 0.85));
    }
    // melody
    if (e > 0.12) {
      const density = 0.35 + 0.65 * e;
      for (let s = 0; s < 8; s++) {
        if (!row.mask[s]) continue;
        const strong = s % 4 === 0;
        if (!strong && rnd() > density) continue;
        if (strong && e < 0.2 && s !== 0) continue;
        let deg;
        if (strong) deg = chordTone(chordRoot, motif[(b * 2 + s / 4) % motif.length]);
        else deg = last + (rnd() < 0.5 ? -1 : 1);
        last = deg;
        const midi = 72 + root + degreeSemis(row.mode, deg);
        const v = (0.1 + 0.16 * e) * (strong ? 1 : 0.72);
        const at = t0 + s * eighth;
        const note = row.voice === "bell" ? bellNote(hz(midi), v) : pluckNote(hz(midi), v);
        put(buf, at, note);
        // a soft echo, so the notes sit in a room
        put(
          buf,
          at + eighth * 1.5,
          note.map((x) => x * 0.26),
        );
        put(
          buf,
          at + eighth * 3,
          note.map((x) => x * 0.1),
        );
      }
    }
    // percussion
    const kind = row.drums;
    if (kind !== "none" && e > 0.3) {
      const v = 0.18 + 0.3 * e;
      if (kind === "beat" || kind === "pulse" || kind === "taiko") {
        const beats = kind === "beat" ? [0, 1, 2, 3] : [0, 2];
        for (const k of beats)
          if (kind !== "taiko" || e > 0.55) put(buf, t0 + k * beat, kickHit(v * (k % 2 ? 0.6 : 1)));
      }
      if (kind === "beat" || kind === "pulse") {
        for (let k = 0; k < 4; k++) put(buf, t0 + k * beat + eighth, hatHit(0.07 + 0.09 * e, hit));
      }
      if (kind === "shaker") {
        for (let s = 0; s < 8; s++)
          put(buf, t0 + s * eighth, shakerHit((s % 2 ? 0.1 : 0.15) * (0.4 + e), hit));
      }
      if (kind === "taiko" && e > 0.6 && (b % 2 === 0 || firstBarOfSection))
        put(buf, t0, taikoHit(0.5 + 0.4 * e, hit));
    }
    // a riser in the bar before a section that is clearly bigger than this one
    if (row.drums !== "none" && b + 1 < bars) {
      const next = energyAt(t0 + bar + bar / 2);
      if (next - e >= 0.3) put(buf, t0 + bar * 0.15, riserSweep(bar * 0.85, 0.16, hit));
    }
  }

  // fade in and out, then normalise to a peak of 0.5 (-6 dBFS) so the peak is the same for short and long pieces
  const fadeIn = Math.min(frames(0.8), N);
  const fadeOut = Math.min(frames(Math.min(2.5, total / 4)), N);
  let peak = 1e-9;
  for (let i = 0; i < N; i++) {
    buf[i] *= Math.min(1, i / fadeIn, (N - 1 - i) / fadeOut);
    peak = Math.max(peak, Math.abs(buf[i]));
  }
  const gain = 0.5 / peak;
  const pcm = new Int16Array(N);
  for (let i = 0; i < N; i++) pcm[i] = Math.round(clamp(buf[i] * gain) * 32767);
  return pcm;
}

/** Peak level of 16-bit samples in dBFS. */
export function peakDb(samples) {
  let p = 1;
  for (const s of samples) p = Math.max(p, Math.abs(s));
  return 20 * Math.log10(p / 32768);
}

/** A short fingerprint of the samples (FNV-1a, 8 hex digits), so two runs can be compared. */
export function hash(samples) {
  let h = 0x811c9dc5;
  for (let i = 0; i < samples.length; i++) {
    h ^= samples[i] & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (samples[i] >> 8) & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** A mono 16-bit WAV file for the samples. */
export function wav(samples, rate = RATE) {
  const data = samples.length * 2;
  const b = Buffer.alloc(44 + data);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + data, 4);
  b.write("WAVE", 8);
  b.write("fmt ", 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(data, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(samples[i], 44 + i * 2);
  return b;
}
