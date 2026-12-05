// Pure pixel helpers for preparing film cut-outs. Arrays in, arrays out: no files, no network, nothing is run.
// Images are flat RGBA byte arrays (Uint8ClampedArray) of width w and height h; alpha and masks are Float32Array or
// Uint8Array of w*h.

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** A separable box blur, `passes` times, radius r pixels. Returns a new Float32Array. */
export function blur(src, w, h, r, passes = 2) {
  let a = Float32Array.from(src);
  if (r < 1) return a;
  const tmp = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += a[y * w + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = sum / n;
        sum += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = sum / n;
        sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
  }
  return a;
}

/** Turn a subject mask (0..1) into a clean alpha: slightly eroded, with a smooth edge. `erode` 0..1, higher cuts closer. */
export function cleanMask(mask, w, h, erode = 0.6) {
  const soft = blur(mask, w, h, 1, 2);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = clamp(((soft[i] - erode) / (1 - erode)) * 1.6);
  return blur(out, w, h, 1, 1);
}

/** Zero everything except the largest connected blob of alpha above `thresh`. Returns a new array. */
export function keepLargest(alpha, w, h, thresh = 0.16) {
  const lab = new Int32Array(w * h);
  const sizes = [0];
  const stack = [];
  let n = 0;
  for (let i = 0; i < w * h; i++) {
    if (lab[i] || alpha[i] < thresh) continue;
    n++;
    sizes[n] = 0;
    lab[i] = n;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop();
      sizes[n]++;
      const x = j % w;
      const y = (j / w) | 0;
      for (const k of [
        x > 0 ? j - 1 : -1,
        x < w - 1 ? j + 1 : -1,
        y > 0 ? j - w : -1,
        y < h - 1 ? j + w : -1,
      ]) {
        if (k >= 0 && !lab[k] && alpha[k] >= thresh) {
          lab[k] = n;
          stack.push(k);
        }
      }
    }
  }
  let best = 1;
  for (let i = 1; i <= n; i++) if (sizes[i] > sizes[best]) best = i;
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) if (lab[i] === best) out[i] = alpha[i];
  return out;
}

/** Feather the left, right and bottom borders (pixels) where the photo itself is cropped. */
export function edgeFade(alpha, w, h, left = 0, right = 0, bottom = 0) {
  const out = new Float32Array(alpha);
  for (let y = 0; y < h; y++) {
    const fb = bottom ? Math.min(1, (h - 1 - y) / bottom) : 1;
    for (let x = 0; x < w; x++) {
      const fl = left ? Math.min(1, x / left) : 1;
      const fr = right ? Math.min(1, (w - 1 - x) / right) : 1;
      out[y * w + x] *= fl * fr * fb;
    }
  }
  return out;
}

/** Boolean dilation by r pixels (square), returns Uint8Array. */
export function dilate(mask, w, h, r) {
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) m[i] = mask[i] > 0.5 ? 1 : 0;
  if (r < 1) return m;
  const hor = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let on = 0;
      for (let k = -r; k <= r && !on; k++) on = m[y * w + clamp(x + k, 0, w - 1)];
      hor[y * w + x] = on;
    }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let on = 0;
      for (let k = -r; k <= r && !on; k++) on = hor[clamp(y + k, 0, h - 1) * w + x];
      out[y * w + x] = on;
    }
  return out;
}

/** Bounding box [x, y, width, height] of pixels above `thresh`, or null. */
export function bbox(alpha, w, h, thresh = 0.05) {
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (alpha[y * w + x] > thresh) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/**
 * Fill the masked pixels of an RGBA image from their surroundings: a push-pull pyramid gives a start value, then the
 * filled pixels are smoothed. A little grain keeps the fill from looking plastic. Modifies and returns `rgba`.
 */
export function inpaint(rgba, mask, w, h, iterations = 400) {
  const lv = [{ w, h, rgb: new Float32Array(w * h * 3), wt: new Float32Array(w * h) }];
  for (let i = 0; i < w * h; i++)
    if (!mask[i]) {
      lv[0].wt[i] = 1;
      for (let k = 0; k < 3; k++) lv[0].rgb[i * 3 + k] = rgba[i * 4 + k];
    }
  while (lv[lv.length - 1].w > 1 || lv[lv.length - 1].h > 1) {
    const p = lv[lv.length - 1];
    const nw = Math.max(1, p.w >> 1);
    const nh = Math.max(1, p.h >> 1);
    const q = { w: nw, h: nh, rgb: new Float32Array(nw * nh * 3), wt: new Float32Array(nw * nh) };
    for (let y = 0; y < p.h; y++)
      for (let x = 0; x < p.w; x++) {
        const pi = y * p.w + x;
        const qi = Math.min(nh - 1, y >> 1) * nw + Math.min(nw - 1, x >> 1);
        q.wt[qi] += p.wt[pi];
        for (let k = 0; k < 3; k++) q.rgb[qi * 3 + k] += p.rgb[pi * 3 + k];
      }
    lv.push(q);
  }
  for (let l = lv.length - 1; l > 0; l--) {
    const c = lv[l];
    const f = lv[l - 1];
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const fi = y * f.w + x;
        if (f.wt[fi] > 0) continue;
        const ci = Math.min(c.h - 1, y >> 1) * c.w + Math.min(c.w - 1, x >> 1);
        const wt = c.wt[ci] > 1e-3 ? c.wt[ci] : 1;
        for (let k = 0; k < 3; k++) f.rgb[fi * 3 + k] = c.rgb[ci * 3 + k] / wt;
        f.wt[fi] = 1e-6;
      }
  }
  const out = lv[0].rgb;
  for (let it = 0; it < iterations; it++)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        for (let k = 0; k < 3; k++)
          out[i * 3 + k] =
            (out[(i - 1) * 3 + k] +
              out[(i + 1) * 3 + k] +
              out[(i - w) * 3 + k] +
              out[(i + w) * 3 + k]) /
            4;
      }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < w * h; i++)
    if (mask[i])
      for (let k = 0; k < 3; k++) rgba[i * 4 + k] = clamp(out[i * 3 + k] + rnd() * 7, 0, 255);
  return rgba;
}

/** Screen-blend a soft radial glow of `color` ([r,g,b]) into rgba, centred at (cx, cy) with radius r. */
export function glow(rgba, w, h, cx, cy, r, color, strength = 0.8) {
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, Math.ceil(cy + r)); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d >= 1) continue;
      const a = strength * (1 - d) ** 1.4;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        const s = rgba[i + k] / 255;
        rgba[i + k] = (1 - (1 - s) * (1 - (color[k] / 255) * a)) * 255;
      }
    }
  return rgba;
}

/** RGBA copy of `rgba` with its alpha replaced by `alpha` (0..1). */
export function withAlpha(rgba, alpha) {
  const out = new Uint8ClampedArray(rgba);
  for (let i = 0; i < alpha.length; i++) out[i * 4 + 3] = Math.round(clamp(alpha[i]) * 255);
  return out;
}

/** Crop an RGBA image to [x, y, cw, ch]. */
export function crop(rgba, w, box) {
  const [x0, y0, cw, ch] = box;
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++)
    out.set(rgba.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
  return out;
}

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) throw new Error(`colour must look like #3cdc64, got "${hex}"`);
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
}
