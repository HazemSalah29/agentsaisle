import type { SceneHandle } from "./scene3d";

/**
 * A 2D photo film: your own Doom and Thor images (and the cut-outs prepared from them) animated from scroll.
 * Everything is composited on a canvas; no pixel of either face is altered, only light, lightning and the moving
 * parts (the emblem, the hammer) are drawn over the photos. Returns null if any asset is missing, so the page can
 * fall back to the 3D set before this touches the canvas.
 */
interface Meta {
  hammer: {
    w: number;
    h: number;
    ox: number;
    oy: number;
    ax: number;
    ay: number;
    angle: number;
    length: number;
  };
  logo: { x: number; y: number; w: number; h: number; cx: number; cy: number };
  thor: { w: number; h: number; fist: number[][] };
  doom: { w: number; h: number };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const range = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error(src));
    i.src = src;
  });

// Eye positions in source-image pixels.
const DOOM_EYES: Array<[number, number]> = [
  [410, 243],
  [528, 262],
];
const THOR_EYES: Array<[number, number]> = [
  [299, 347],
  [352, 347],
];
const FIST: [number, number] = [350, 778];

export async function createPhotoScene(opts: {
  canvas: HTMLCanvasElement;
  reduced: boolean;
  base: string;
}): Promise<SceneHandle | null> {
  const { canvas, reduced, base } = opts;
  let meta: Meta;
  let doomPlate: HTMLImageElement,
    logo: HTMLImageElement,
    thorPlate: HTMLImageElement,
    hammer: HTMLImageElement;
  try {
    const res = await fetch(`${base}/meta.json`);
    if (!res.ok) return null;
    meta = (await res.json()) as Meta;
    [doomPlate, logo, thorPlate, hammer] = await Promise.all([
      loadImg(`${base}/doom-plate.jpg`),
      loadImg(`${base}/logo.png`),
      loadImg(`${base}/thor-plate.jpg`),
      loadImg(`${base}/hammer.png`),
    ]);
  } catch {
    return null;
  }
  const ctx0 = canvas.getContext("2d");
  if (!ctx0) return null;
  const ctx: CanvasRenderingContext2D = ctx0;

  let W = 1,
    H = 1,
    dpr = 1;
  let backdrops: { doom: HTMLCanvasElement; thor: HTMLCanvasElement } | null = null;
  const makeBackdrop = (img: HTMLImageElement) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(W / 4));
    c.height = Math.max(1, Math.round(H / 4));
    const g = c.getContext("2d");
    if (!g) return c;
    const s = Math.max(c.width / img.width, c.height / img.height);
    g.filter = "blur(8px) brightness(0.55) saturate(1.1)";
    g.drawImage(
      img,
      (c.width - img.width * s) / 2,
      (c.height - img.height * s) / 2,
      img.width * s,
      img.height * s,
    );
    return c;
  };
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || 1;
    H = canvas.clientHeight || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    backdrops = { doom: makeBackdrop(doomPlate), thor: makeBackdrop(thorPlate) };
  };

  let progress = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let raf = 0;
  let visible = true;
  const t0 = performance.now();

  // ---- drawing helpers (image space) -----------------------------------------------------------------------
  const glow = (x: number, y: number, r: number, color: string, a: number) => {
    if (a <= 0.01) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = Math.min(1, a);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  };
  const bolt = (
    r: () => number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w: number,
    a: number,
    col: [string, string],
    depth = 0,
  ) => {
    const n = 12;
    const pts: Array<[number, number]> = [[x0, y0]];
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (let i = 1; i < n; i++) {
      const f = i / n;
      const j = Math.min(60, len * 0.18) * (1 - f * 0.4);
      pts.push([x0 + (x1 - x0) * f + (r() - 0.5) * j, y0 + (y1 - y0) * f + (r() - 0.5) * j]);
    }
    pts.push([x1, y1]);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const [lw, al, c] of [
      [w * 5, a * 0.22, col[0]],
      [w, a, col[1]],
    ] as const) {
      ctx.strokeStyle = c;
      ctx.globalAlpha = al;
      ctx.lineWidth = lw;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (depth < 1) {
      for (let k = 0; k < 2; k++) {
        const [fx, fy] = pts[3 + Math.floor(r() * 5)] ?? pts[3]!;
        const ang = Math.atan2(y1 - y0, x1 - x0) + (r() - 0.5) * 1.6;
        const l = len * (0.25 + r() * 0.3);
        bolt(
          r,
          fx,
          fy,
          fx + Math.cos(ang) * l,
          fy + Math.sin(ang) * l,
          w * 0.6,
          a * 0.8,
          col,
          depth + 1,
        );
      }
    }
  };

  /** Flash envelope (0..1) for events starting at `events` ms, each lasting 380 ms. */
  const flashAt = (t: number, events: number[]) => {
    let a = 0;
    for (const f of events) {
      const k = t - f;
      if (k < 0 || k > 380) continue;
      a = Math.max(a, k < 70 ? k / 70 : k < 150 ? 0.4 : k < 220 ? 1 : 1 - (k - 220) / 160);
    }
    return a;
  };
  // Flash events: sparse before the hammer lands, then one every 0.42 s (about 2.4 per second, under the 3 per second limit).
  const LOOP = 11200;
  const EVENTS_CALM = [900, 3600];
  const EVENTS_STORM = Array.from({ length: 20 }, (_, i) => 200 + i * 560);

  function frame() {
    raf = 0;
    if (!visible) return;
    const t = performance.now() - t0;
    const s = t / 1000;
    const p = progress;
    pointer.sx += (pointer.x - pointer.sx) * 0.06;
    pointer.sy += (pointer.y - pointer.sy) * 0.06;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const aO = 1 - range(p, 0.3, 0.42);
    const bO = range(p, 0.34, 0.46) * (1 - range(p, 0.84, 0.92));
    const tl = (t % LOOP) | 0;
    const stormK = range(p, 0.46, 0.68); // 0 calm -> 1 full storm
    const flash = reduced
      ? 0
      : Math.max(
          flashAt(tl, EVENTS_CALM) * 0.5,
          stormK > 0.6 ? flashAt(tl, EVENTS_STORM) * stormK : 0,
        );

    const impactT = range(p, 0.68, 0.84);
    const shake = reduced ? 0 : Math.max(0, 1 - Math.abs(range(p, 0.68, 0.76) - 0.08) * 8) * 5;

    const layer = (
      img: HTMLImageElement,
      bd: HTMLCanvasElement | undefined,
      alpha: number,
      push: number,
      draw: (sc: number) => void,
    ) => {
      if (alpha <= 0.005) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (bd) ctx.drawImage(bd, 0, 0, W, H);
      const fit = (H / img.height) * 0.98;
      const cam = 1 + push;
      const sx = (reduced ? 0 : pointer.sx * 10) + (shake ? (Math.random() - 0.5) * shake : 0);
      const sy = (reduced ? 0 : pointer.sy * 6) + (shake ? (Math.random() - 0.5) * shake : 0);
      ctx.translate(W / 2 + sx, H * 0.5 + sy);
      ctx.scale(fit * cam, fit * cam);
      ctx.translate(-img.width / 2, -img.height / 2);
      ctx.drawImage(img, 0, 0);
      draw(fit * cam);
      ctx.restore();
    };

    // ---- scene A: the hooded tyrant and the floating emblem -----------------------------------------------
    layer(doomPlate, backdrops?.doom, aO, easeOut(range(p, 0, 0.42)) * 0.16, () => {
      const L = meta.logo;
      const bob = reduced ? 0 : Math.sin(s * 1.5) * 16 - range(p, 0, 0.4) * 30;
      const tilt = reduced ? 0 : Math.sin(s * 0.9) * 0.025;
      const k = 1 + (reduced ? 0 : Math.sin(s * 1.5 + 1) * 0.015);
      ctx.globalCompositeOperation = "screen";
      glow(
        L.cx,
        L.cy + bob,
        230,
        "rgba(70,255,110,1)",
        reduced ? 0.45 : 0.45 + 0.2 * Math.sin(s * 3) + flash * 0.3,
      );
      ctx.globalCompositeOperation = "source-over";
      ctx.save();
      ctx.translate(L.cx, L.cy + bob);
      ctx.rotate(tilt);
      ctx.scale(k, k);
      ctx.translate(-L.cx, -L.cy);
      ctx.drawImage(logo, L.x, L.y);
      ctx.restore();
      ctx.globalCompositeOperation = "screen";
      if (!reduced) {
        // green arcs crawling over the ring, redrawn about 14 times a second
        const r = rng(900 + Math.floor(s * 14) * 17);
        for (let i = 0; i < 4; i++) {
          const a0 = r() * Math.PI * 2;
          const rad = 150 + r() * 25;
          const x0 = L.cx + Math.cos(a0) * rad,
            y0 = L.cy + bob + Math.sin(a0) * rad;
          bolt(
            r,
            x0,
            y0,
            x0 + (r() - 0.5) * 120,
            y0 + (r() - 0.5) * 120,
            1.6,
            0.55 + 0.4 * Math.sin(s * 7 + i),
            ["#2cff6a", "#d6ffe0"],
            1,
          );
        }
      }
      const pulse = reduced ? 0.7 : 0.65 + 0.3 * Math.sin(s * 2.2);
      for (const [x, y] of DOOM_EYES) {
        glow(x, y, 54, "rgba(90,255,100,1)", pulse);
        glow(x, y, 16, "rgba(235,255,230,1)", pulse * 0.9);
      }
      ctx.globalCompositeOperation = "source-over";
    });

    // ---- scene B: the storm bearer, the hammer recall and lightning from the eyes ---------------------------
    layer(thorPlate, backdrops?.thor, bO, 0.04 + easeOut(range(p, 0.4, 0.84)) * 0.1, () => {
      const hm = meta.hammer;
      const th = hm.angle;
      const px = hm.ax + Math.cos(th) * hm.length * 0.45;
      const py = hm.ay + Math.sin(th) * hm.length * 0.45;
      const tt = reduced ? 1 : easeOut(range(p, 0.5, 0.7));
      // quadratic path from far off the top right to the resting grip
      const S: [number, number] = [meta.thor.w * 1.9, -meta.thor.h * 0.55];
      const C: [number, number] = [meta.thor.w * 1.2, meta.thor.h * 0.05];
      const u = 1 - tt;
      const hx = u * u * S[0] + 2 * u * tt * C[0] + tt * tt * px;
      const hy = u * u * S[1] + 2 * u * tt * C[1] + tt * tt * py;
      const rot = th + (reduced ? 0 : -u * Math.PI * 7);
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(rot);
      ctx.drawImage(hammer, -(hm.ox + hm.length * 0.45), -hm.oy);
      ctx.restore();
      // the fist stays in front of the handle
      ctx.save();
      ctx.beginPath();
      meta.thor.fist.forEach(([x, y], i) => (i ? ctx.lineTo(x!, y!) : ctx.moveTo(x!, y!)));
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(thorPlate, 0, 0);
      ctx.restore();

      ctx.globalCompositeOperation = "screen";
      if (!reduced) {
        // sky flashes and sky bolts (new ones on every flash)
        glow(560, 300, 520, "rgba(170,210,255,1)", 0.42 * flash);
        const id = Math.max(0, Math.floor((tl - 200) / 420));
        const r = rng(3000 + id * 131);
        if (flash > 0.25) {
          bolt(r, 560 + (id % 3) * 40, -40, 480 - (id % 4) * 50, 330, 3.2, flash, [
            "#6aa8ff",
            "#eaf4ff",
          ]);
          bolt(r, 120 + (id % 5) * 70, -40, 200 + (id % 4) * 40, 230, 2.4, flash * 0.9, [
            "#6aa8ff",
            "#eaf4ff",
          ]);
          if (stormK > 0.5)
            bolt(r, 330, -40, 330 + (r() - 0.5) * 80, 300, 2.6, flash * 0.9, [
              "#6aa8ff",
              "#eaf4ff",
            ]);
        }
        // lightning from the eyes: several forking bolts per eye, redrawn about 16 times a second
        const er = rng(7000 + Math.floor(s * 16) * 53);
        const n = Math.round(1 + stormK * 3);
        for (const [x, y] of THOR_EYES) {
          for (let i = 0; i < n; i++) {
            const ang = -Math.PI / 2 + (er() - 0.5) * Math.PI * 1.9;
            const len = 110 + er() * (110 + stormK * 170);
            bolt(
              er,
              x,
              y,
              x + Math.cos(ang) * len,
              y + Math.sin(ang) * len,
              1.8 + stormK * 1.6,
              0.7 + 0.3 * er(),
              ["#5a9bff", "#f2f8ff"],
            );
          }
        }
        // electricity crackling along the hammer, drawn in the hammer's own frame so it follows it in flight
        const hr = rng(500 + Math.floor(s * 14) * 31);
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(rot);
        ctx.strokeStyle = "#cfe6ff";
        ctx.shadowColor = "#6aa8ff";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const a = hr() * 0.4;
          const b = a + 0.25 + hr() * 0.3;
          ctx.globalAlpha = (0.5 + 0.5 * hr()) * (0.5 + 0.5 * Math.min(1, flash + 0.5));
          ctx.beginPath();
          ctx.moveTo((a - 0.45) * hm.length, 0);
          for (let q = a; q < b; q += 0.03) ctx.lineTo((q - 0.45) * hm.length, (hr() - 0.5) * 30);
          ctx.stroke();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      // eyes: steady glow, a surge on every flash and as the storm builds
      const eyeA = Math.min(
        1,
        0.7 + stormK * 0.3 + flash * 0.4 + (reduced ? 0 : 0.1 * Math.sin(s * 5)),
      );
      for (const [x, y] of THOR_EYES) {
        glow(x, y, 46 + stormK * 30, "rgba(120,190,255,1)", eyeA);
        glow(x, y, 14, "rgba(255,255,255,1)", eyeA * 0.9);
      }
      // impact ring where the hammer lands
      if (!reduced && impactT > 0 && impactT < 1) {
        ctx.strokeStyle = "#bfe0ff";
        ctx.globalAlpha = 0.85 * (1 - impactT);
        ctx.lineWidth = 6 * (1 - impactT) + 1;
        ctx.beginPath();
        ctx.arc(FIST[0], FIST[1], 20 + impactT * 520, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = "source-over";
    });

    // a cool wash over everything on each flash
    if (flash > 0.02 && bO > 0.3) {
      ctx.fillStyle = "#9fc4ff";
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.07 * flash;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }

    // a soft vignette keeps the edges of the portrait photos from fighting the page
    const vg = ctx.createRadialGradient(
      W / 2,
      H / 2,
      Math.min(W, H) * 0.35,
      W / 2,
      H / 2,
      Math.max(W, H) * 0.75,
    );
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    if (!reduced) raf = requestAnimationFrame(frame);
  }

  const ro = new ResizeObserver(() => {
    resize();
    if (!raf) raf = requestAnimationFrame(frame);
  });
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    visible = Boolean(e?.isIntersecting);
    if (visible && !raf) raf = requestAnimationFrame(frame);
  });
  io.observe(canvas);
  resize();
  raf = requestAnimationFrame(frame);

  return {
    setProgress(p) {
      progress = p;
      if (!raf && visible) raf = requestAnimationFrame(frame);
    },
    setPointer(x, y) {
      pointer.x = x;
      pointer.y = y;
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    },
  };
}
