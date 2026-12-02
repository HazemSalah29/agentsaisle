// The maths of video-reanimate: pure functions on small grey frames (Uint8Array each, all the same size).
// No files, no processes. Every number is measured from the pixels; the labels are estimates and say so.

export const MOVE = 0.004; // mean frame change (0..1) above which something is moving
export const CUT = 0.18; // a change this big, and much bigger than its neighbours, is a cut
export const PIXEL = 12; // a pixel counts as changed when it moved by more than this (of 255)

/** Mean absolute difference of two frames, 0..1. */
export function meanDiff(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length / 255;
}

/** Change between each frame and the one before it (first value 0). */
export function activity(frames) {
  return frames.map((f, i) => (i === 0 ? 0 : meanDiff(frames[i - 1], f)));
}

/** Frame indexes where the picture is cut (a spike that its neighbours do not share). */
export function findCuts(act, cut = CUT) {
  const out = [];
  for (let i = 1; i < act.length; i++) {
    const near = Math.max(act[i - 1] ?? 0, act[i + 1] ?? 0);
    if (act[i] >= cut && act[i] >= 3 * near) out.push(i);
  }
  return out;
}

/** Share of the frame that changed between two frames, as a box {x0,y0,x1,y1} in 0..1, or null. */
function changedBox(a, b, w, h, into) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (Math.abs(a[i] - b[i]) > PIXEL) {
        into.x0 = Math.min(into.x0, x);
        into.x1 = Math.max(into.x1, x);
        into.y0 = Math.min(into.y0, y);
        into.y1 = Math.max(into.y1, y);
      }
    }
}

/** Guess the easing from where the change is concentrated inside a motion segment. Always an estimate. */
export function easingGuess(values) {
  if (values.length < 4) return "too short to tell";
  const sum = values.reduce((s, v) => s + v, 0) || 1;
  const mean = sum / values.length;
  const peak = Math.max(...values);
  const at = values.indexOf(peak) / (values.length - 1);
  if (peak / mean < 1.4) return "linear";
  if (at < 0.35) return "ease-out (fast start, soft landing)";
  if (at > 0.65) return "ease-in (slow start, fast end)";
  return "ease-in-out";
}

/**
 * Split the clip into motion segments: runs of moving frames, joined across gaps of up to `gap` frames, with
 * cuts kept as their own one-frame segments. Each has start/end frames, peak change, the box that moved and
 * an easing guess.
 */
export function segments(frames, w, h, { gap = 2, move = MOVE, cut = CUT } = {}) {
  const act = activity(frames);
  const cuts = new Set(findCuts(act, cut));
  const runs = [];
  let cur = null;
  let quiet = 0;
  for (let i = 1; i < act.length; i++) {
    const moving = act[i] > move && !cuts.has(i);
    if (moving) {
      if (!cur) cur = { start: i, end: i };
      else cur.end = i;
      quiet = 0;
    } else if (cur && ++quiet > gap) {
      runs.push(cur);
      cur = null;
      quiet = 0;
    }
  }
  if (cur) runs.push(cur);
  const out = [];
  for (const r of runs) {
    const box = { x0: w, y0: h, x1: 0, y1: 0 };
    for (let i = r.start; i <= r.end; i++) changedBox(frames[i - 1], frames[i], w, h, box);
    const vals = act.slice(r.start, r.end + 1);
    out.push({
      kind: "motion",
      start: r.start,
      end: r.end,
      peak: Math.max(...vals),
      box:
        box.x1 >= box.x0
          ? { x0: box.x0 / w, y0: box.y0 / h, x1: (box.x1 + 1) / w, y1: (box.y1 + 1) / h }
          : null,
      easing: easingGuess(vals),
    });
  }
  for (const i of cuts)
    out.push({ kind: "cut", start: i, end: i, peak: act[i], box: null, easing: "cut" });
  return out.sort((a, b) => a.start - b.start);
}

/** Holds: stretches longer than `minFrames` where nothing moves, as {start,end} frames. */
export function holds(act, minFrames, move = MOVE) {
  const out = [];
  let from = null;
  for (let i = 0; i <= act.length; i++) {
    const still = i < act.length && (i === 0 || act[i] <= move);
    if (still && from === null) from = i;
    if (!still && from !== null) {
      if (i - from >= minFrames) out.push({ start: from, end: i - 1 });
      from = null;
    }
  }
  return out;
}

/** Pearson correlation of two equal-length curves; 1 when both are flat and equal. */
export function correlation(a, b) {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  const ma = a.slice(0, n).reduce((s, v) => s + v, 0) / n;
  const mb = b.slice(0, n).reduce((s, v) => s + v, 0) / n;
  let ab = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < n; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  if (aa === 0 && bb === 0) return 1;
  if (aa === 0 || bb === 0) return 0;
  return ab / Math.sqrt(aa * bb);
}

/** The fidelity levels: what a copy has to meet. */
export const LEVELS = {
  motion: { label: "motion-faithful", timingMs: 80, mismatch: Infinity, correlation: 0.8 },
  pixel: { label: "pixel-faithful", timingMs: 40, mismatch: 0.03, correlation: 0.9 },
};

/**
 * Compare a reference with a copy, frame for frame. Both are arrays of equal-size frames at the same rate.
 * Pairs the motion segments in order and reports timing errors in milliseconds, the mean mismatch and how
 * alike the two activity curves are, then a pass or fail for the level.
 */
export function compare(ref, clone, w, h, fps, level = "motion") {
  const spec = LEVELS[level];
  if (!spec) throw new Error(`Unknown level "${level}" (motion or pixel).`);
  const n = Math.min(ref.length, clone.length);
  const ms = (f) => (f / fps) * 1000;
  let mismatch = 0;
  for (let i = 0; i < n; i++) mismatch += meanDiff(ref[i], clone[i]);
  mismatch = n ? mismatch / n : 1;
  const ra = activity(ref.slice(0, n));
  const ca = activity(clone.slice(0, n));
  const rs = segments(ref.slice(0, n), w, h);
  const cs = segments(clone.slice(0, n), w, h);
  const rows = [];
  const used = new Set();
  for (const r of rs) {
    let best = -1;
    let bestD = Infinity;
    cs.forEach((c, j) => {
      if (used.has(j) || c.kind !== r.kind) return;
      const d = Math.abs(c.start - r.start);
      if (d < bestD) [best, bestD] = [j, d];
    });
    if (best === -1) {
      rows.push({ kind: r.kind, at: ms(r.start), missing: true, ok: false });
      continue;
    }
    used.add(best);
    const c = cs[best];
    const startMs = ms(c.start - r.start);
    const endMs = ms(c.end - r.end);
    const ok = Math.abs(startMs) <= spec.timingMs && Math.abs(endMs) <= spec.timingMs;
    rows.push({ kind: r.kind, at: ms(r.start), startMs, endMs, easing: [r.easing, c.easing], ok });
  }
  const extra = cs.filter((_, j) => !used.has(j)).map((c) => ({ kind: c.kind, at: ms(c.start) }));
  const corr = correlation(ra, ca);
  const lengthMs = (Math.abs(ref.length - clone.length) / fps) * 1000;
  const checks = {
    segments: rows.every((r) => r.ok) && extra.length === 0,
    curve: corr >= spec.correlation,
    mismatch: mismatch <= spec.mismatch,
    length: lengthMs <= spec.timingMs,
  };
  return {
    level,
    frames: n,
    mismatch,
    correlation: corr,
    lengthMs,
    rows,
    extra,
    checks,
    pass: Object.values(checks).every(Boolean),
  };
}
