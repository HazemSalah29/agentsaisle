/**
 * Lightning that looks like lightning: a fractal channel (midpoint displacement at many scales), forks that thin out
 * and fork again, a taper along the length, a white core inside a blue bloom, and the same channel flickering through
 * several return strokes instead of a fresh squiggle every frame. Drawn on a 2D canvas that is used as an additive
 * texture. Pure functions plus one draw call; no randomness except through the `rand` you pass in.
 */
export type Pt = [number, number];
export interface Stroke {
  pts: Pt[];
  /** Relative width, 1 for the main channel. */
  w: number;
}
export interface Palette {
  halo: string;
  mid: string;
  core: string;
}
export const BLUE: Palette = { halo: "70,120,255", mid: "150,190,255", core: "255,255,255" };
export const GREEN: Palette = { halo: "40,220,90", mid: "130,255,160", core: "235,255,240" };

/** Midpoint displacement: each level splits every segment and nudges the midpoint sideways. */
export function displace(rand: () => number, a: Pt, b: Pt, levels: number, rough = 0.3): Pt[] {
  let pts: Pt[] = [a, b];
  let amp = Math.hypot(b[0] - a[0], b[1] - a[1]) * rough;
  for (let l = 0; l < levels; l++) {
    const next: Pt[] = [pts[0] as Pt];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i] as Pt;
      const q = pts[i + 1] as Pt;
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const len = Math.hypot(dx, dy) || 1;
      const off = (rand() - 0.5) * 2 * amp;
      next.push([(p[0] + q[0]) / 2 - (dy / len) * off, (p[1] + q[1]) / 2 + (dx / len) * off]);
      next.push(q);
    }
    pts = next;
    amp *= 0.55;
  }
  return pts;
}

/** A main channel from a to b with forks (and forks of forks) that leave at an angle and thin out. */
export function makeBolt(
  rand: () => number,
  a: Pt,
  b: Pt,
  opts: { levels?: number; forks?: number; rough?: number } = {},
): Stroke[] {
  const { levels = 6, forks = 4, rough = 0.28 } = opts;
  const main = displace(rand, a, b, levels, rough);
  const out: Stroke[] = [{ pts: main, w: 1 }];
  const mainLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const fork = (from: Pt[], depth: number, wScale: number, count: number) => {
    for (let k = 0; k < count; k++) {
      const i = Math.floor(from.length * (0.15 + rand() * 0.65));
      const s = from[i] as Pt;
      const prev = from[Math.max(0, i - 3)] as Pt;
      const base = Math.atan2(s[1] - prev[1], s[0] - prev[0]);
      const ang = base + (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.5);
      const len = mainLen * (0.14 + rand() * 0.2) * (depth === 0 ? 1 : 0.55);
      const end: Pt = [s[0] + Math.cos(ang) * len, s[1] + Math.sin(ang) * len];
      const pts = displace(rand, s, end, depth === 0 ? 5 : 3, rough);
      out.push({ pts, w: wScale });
      if (depth === 0 && rand() < 0.7) fork(pts, 1, wScale * 0.5, 1);
    }
  };
  fork(main, 0, 0.45, forks);
  return out;
}

/** Brightness of the return strokes over `k` ms: a bright first stroke, a dip, a second strike, then decay. */
export function flicker(k: number): number {
  if (k < 0 || k > 420) return 0;
  if (k < 50) return k / 50;
  if (k < 110) return 1 - ((k - 50) / 60) * 0.7;
  if (k < 170) return 0.3 + ((k - 110) / 60) * 0.7;
  if (k < 230) return 1 - ((k - 170) / 60) * 0.55;
  return Math.max(0, 0.45 * (1 - (k - 230) / 190));
}

/**
 * Draw strokes additively. `toPx` maps a point to canvas pixels, `scale` is pixels per unit of main-channel width,
 * `intensity` is 0..1. Each stroke is drawn in four passes (wide faint halo to white core) with a taper.
 */
export function drawBolt(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  toPx: (p: Pt) => Pt,
  scale: number,
  intensity: number,
  pal: Palette,
) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const passes: Array<[number, number, string]> = [
    [11, 0.07, pal.halo],
    [5, 0.16, pal.halo],
    [2.3, 0.45, pal.mid],
    [1, 1, pal.core],
  ];
  for (const st of strokes) {
    const n = st.pts.length - 1;
    for (const [m, a, col] of passes) {
      ctx.strokeStyle = `rgba(${col},${Math.min(1, a * intensity)})`;
      for (let i = 0; i < n; i++) {
        const taper = 1 - (i / n) * 0.65;
        ctx.lineWidth = Math.max(0.6, scale * st.w * m * taper);
        const p = toPx(st.pts[i] as Pt);
        const q = toPx(st.pts[i + 1] as Pt);
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(q[0], q[1]);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
