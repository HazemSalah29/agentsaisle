import type * as THREE_NS from "three";
import type { SceneHandle } from "./scene3d";
import { BLUE, GREEN, drawBolt, flicker, makeBolt, type Pt, type Stroke } from "./lightning";

type THREE = typeof THREE_NS;

/**
 * The 3D film set built from your own photos: the characters are cut out (subject lifting) and placed as planes at
 * different depths in a real perspective scene, with the emblem floating in front of Doom, fog drifting in front of and
 * behind them, and fractal lightning drawn onto an additive layer. Thor and his hammer are exactly as photographed.
 * Nothing about either face is altered: only light, lightning and the floating emblem are added. Returns null when the
 * assets are missing or WebGL is unavailable.
 */
interface Meta {
  logo: { x: number; y: number; w: number; h: number; cx: number; cy: number };
  thor: { w: number; h: number };
  doom: { w: number; h: number };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const range = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Eye positions in source-image pixels.
const DOOM_EYES: Array<[number, number]> = [
  [410, 243],
  [528, 262],
];
const THOR_EYES: Array<[number, number]> = [
  [299, 347],
  [352, 347],
];

// The lightning layer: a square of world space drawn on a 2D canvas.
const BOLT_WORLD = 7.2;
const BOLT_PX = 1024;
const PX_PER_UNIT = BOLT_PX / BOLT_WORLD;
const toPx = ([x, y]: Pt): Pt => [
  (x + BOLT_WORLD / 2) * PX_PER_UNIT,
  (BOLT_WORLD / 2 - y) * PX_PER_UNIT,
];

export async function createPhotoScene3D(opts: {
  canvas: HTMLCanvasElement;
  reduced: boolean;
  base: string;
}): Promise<SceneHandle | null> {
  const { canvas, reduced, base } = opts;
  let meta: Meta;
  try {
    const res = await fetch(`${base}/meta.json`);
    if (!res.ok) return null;
    meta = (await res.json()) as Meta;
  } catch {
    return null;
  }
  const T: THREE = await import("three");
  let renderer: THREE_NS.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;

  const loader = new T.TextureLoader();
  const tex = async (name: string) => {
    const t = await loader.loadAsync(`${base}/${name}`);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  let textures: Record<"doom" | "logo" | "thor", THREE_NS.Texture>;
  try {
    const [doom, logo, thor] = await Promise.all([
      tex("doom-cut.png"),
      tex("logo.png"),
      tex("thor-full.png"),
    ]);
    textures = { doom, logo, thor };
  } catch {
    renderer.dispose();
    return null;
  }

  const scene = new T.Scene();
  const CAM_Z = 9.2;
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 60);
  const PH = 5.4; // world height of a photo plane
  const K = PH / meta.doom.h; // world units per source pixel
  const wx = (ix: number, iw: number) => (ix - iw / 2) * K;
  const wy = (iy: number, ih: number) => (ih / 2 - iy) * K;

  type Item = {
    mat: THREE_NS.Material & { opacity: number };
    base: number;
    obj: THREE_NS.Object3D;
  };
  const doomItems: Item[] = [];
  const thorItems: Item[] = [];
  const disposables: Array<{ dispose(): void }> = [];
  const track = <X extends { dispose(): void }>(x: X): X => (disposables.push(x), x);
  const reg = (list: Item[], obj: THREE_NS.Object3D, mat: Item["mat"], base = 1) => {
    list.push({ mat, base, obj });
    return obj;
  };

  const planeMat = (map: THREE_NS.Texture) =>
    track(
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  /** A plane for a source image of `iw` by `ih` pixels at depth z, scaled so it looks the same size as at z = 0. */
  const photoPlane = (map: THREE_NS.Texture, iw: number, ih: number, z: number, order: number) => {
    const sc = (CAM_Z - z) / CAM_Z;
    const mat = planeMat(map);
    const m = new T.Mesh(track(new T.PlaneGeometry(iw * K * sc, ih * K * sc)), mat);
    m.position.z = z;
    m.renderOrder = order;
    return { mesh: m, mat, sc };
  };

  const soft = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    if (g) {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.45, "rgba(255,255,255,0.35)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
    return track(new T.CanvasTexture(c));
  })();
  const sprite = (
    color: number,
    opacity: number,
    size: number,
    additive: boolean,
    order: number,
  ) => {
    const mat = track(
      new T.SpriteMaterial({
        map: soft,
        color,
        transparent: true,
        opacity,
        depthTest: false,
        depthWrite: false,
        blending: additive ? T.AdditiveBlending : T.NormalBlending,
      }),
    );
    const s = new T.Sprite(mat);
    s.scale.set(size, size, 1);
    s.renderOrder = order;
    return { s, mat };
  };

  // ---- Doom ---------------------------------------------------------------------------------------------------
  const doom = photoPlane(textures.doom, meta.doom.w, meta.doom.h, 0, 10);
  scene.add(doom.mesh);
  reg(doomItems, doom.mesh, doom.mat);
  const L = meta.logo;
  const logoZ = 0.75;
  const logo = photoPlane(textures.logo, L.w, L.h, logoZ, 12);
  const logoRest = new T.Vector3(
    wx(L.x + L.w / 2, meta.doom.w) * logo.sc,
    wy(L.y + L.h / 2, meta.doom.h) * logo.sc,
    logoZ,
  );
  scene.add(logo.mesh);
  reg(doomItems, logo.mesh, logo.mat);
  const logoGlow = sprite(0x46ff6e, 0.5, 4.2, true, 11);
  scene.add(logoGlow.s);
  reg(doomItems, logoGlow.s, logoGlow.mat, 0.5);
  const doomEyeGlow = DOOM_EYES.map(([x, y]) => {
    const g = sprite(0x7dff7a, 0.7, 0.42, true, 14);
    g.s.position.set(wx(x, meta.doom.w), wy(y, meta.doom.h), 0.05);
    scene.add(g.s);
    reg(doomItems, g.s, g.mat, 0.7);
    return g;
  });

  // ---- Thor, with his hammer exactly as photographed ---------------------------------------------------------------
  const thor = photoPlane(textures.thor, meta.thor.w, meta.thor.h, 0, 10);
  scene.add(thor.mesh);
  reg(thorItems, thor.mesh, thor.mat);
  const thorEyeGlow = THOR_EYES.map(([x, y]) => {
    const g = sprite(0x8cc8ff, 0.5, 0.34, true, 14);
    g.s.position.set(wx(x, meta.thor.w), wy(y, meta.thor.h), 0.05);
    scene.add(g.s);
    reg(thorItems, g.s, g.mat, 0.5);
    return g;
  });

  // ---- fog in front of and behind the characters, and dust ------------------------------------------------------
  const fogs = Array.from({ length: 14 }, (_, i) => {
    const front = i % 3 === 0;
    const baseOpacity = front ? 0.1 : 0.16;
    const f = sprite(
      i % 2 ? 0x4dd38a : 0x5a8cff,
      baseOpacity,
      5 + (i % 4) * 1.4,
      false,
      front ? 16 : 5,
    );
    f.s.position.set(
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 5,
      front ? 1.6 : -2.5 - Math.random() * 2,
    );
    scene.add(f.s);
    return { f, baseX: f.s.position.x, baseY: f.s.position.y, ph: Math.random() * 6, baseOpacity };
  });
  const DUST = 220;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 10;
    dustPos[i * 3 + 1] = Math.random() * 7 - 3.5;
    dustPos[i * 3 + 2] = Math.random() * 5 - 2;
  }
  const dustGeo = track(new T.BufferGeometry());
  const dustAttr = new T.BufferAttribute(dustPos, 3);
  dustGeo.setAttribute("position", dustAttr);
  const dust = new T.Points(
    dustGeo,
    track(
      new T.PointsMaterial({
        color: 0xcfe6ff,
        size: 0.035,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        depthTest: false,
      }),
    ),
  );
  dust.renderOrder = 17;
  scene.add(dust);

  // ---- lightning layer: a 2D canvas shown as an additive plane at the depth of the faces ------------------------
  const boltCanvas = document.createElement("canvas");
  boltCanvas.width = boltCanvas.height = BOLT_PX;
  const bctx = boltCanvas.getContext("2d");
  const boltTex = track(new T.CanvasTexture(boltCanvas));
  boltTex.colorSpace = T.SRGBColorSpace;
  const boltPlane = new T.Mesh(
    track(new T.PlaneGeometry(BOLT_WORLD, BOLT_WORLD)),
    track(
      new T.MeshBasicMaterial({
        map: boltTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: T.AdditiveBlending,
        toneMapped: false,
      }),
    ),
  );
  boltPlane.position.z = 0.06;
  boltPlane.renderOrder = 18;
  scene.add(boltPlane);

  const flashPlane = new T.Mesh(
    track(new T.PlaneGeometry(40, 40)),
    track(
      new T.MeshBasicMaterial({
        color: 0x9fc4ff,
        transparent: true,
        opacity: 0,
        depthTest: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  flashPlane.renderOrder = 19;
  flashPlane.position.z = 3;
  scene.add(flashPlane);

  // cached lightning channels: sky strikes live for a whole flash event; eye arcs are re-rolled about 7 times a second
  let skyId = -1;
  let skyBolts: Stroke[][] = [];
  let eyeSlot = -1;
  let eyeArcs: Stroke[][] = [];
  let logoSlot = -1;
  let logoArcs: Stroke[][] = [];
  let lastDrawn = false;

  // ---- loop --------------------------------------------------------------------------------------------------
  let progress = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let raf = 0;
  let visible = true;
  const t0 = performance.now();

  const setGroup = (list: Item[], a: number) => {
    for (const it of list) {
      it.obj.visible = a > 0.01;
      it.mat.opacity = it.base * a;
    }
  };
  // Strike times (ms into a loop): two quiet ones early, then one about every 0.9 s once the storm builds.
  const LOOP = 18000;
  const STRIKES_CALM = [900, 4200];
  const STRIKES_STORM = Array.from({ length: 18 }, (_, i) => 300 + i * 900);
  const strikeAt = (t: number, list: number[]) => {
    let best = 0;
    let id = -1;
    list.forEach((s, i) => {
      const f = flicker(t - s);
      if (f > best) {
        best = f;
        id = i;
      }
    });
    return { f: best, id };
  };

  function frame() {
    raf = 0;
    if (!visible) return;
    const t = performance.now() - t0;
    const s = t / 1000;
    const p = progress;
    pointer.sx += (pointer.x - pointer.sx) * 0.06;
    pointer.sy += (pointer.y - pointer.sy) * 0.06;

    const aO = 1 - range(p, 0.3, 0.42);
    const bO = range(p, 0.34, 0.46) * (1 - range(p, 0.84, 0.92));
    setGroup(doomItems, aO);
    setGroup(thorItems, bO);
    const tl = t % LOOP;
    const stormK = range(p, 0.46, 0.68);
    const calm = strikeAt(tl, STRIKES_CALM);
    const storm = stormK > 0.4 ? strikeAt(tl, STRIKES_STORM) : { f: 0, id: -1 };
    const flash = reduced ? 0 : Math.max(calm.f * 0.5, storm.f * stormK);

    // camera: push toward Doom, settle for Thor; the layers at different depths give real parallax
    const camZ =
      CAM_Z -
      easeOut(range(p, 0, 0.42)) * 1.5 +
      range(p, 0.42, 0.5) * 1.2 -
      range(p, 0.5, 0.84) * 0.6;
    camera.position.set(pointer.sx * 0.4, -pointer.sy * 0.22, camZ);
    camera.lookAt(0, 0, 0);

    // Doom: floating emblem, glow and eyes
    const bob = reduced ? 0 : Math.sin(s * 1.5) * 0.12;
    logo.mesh.position.set(logoRest.x, logoRest.y + bob + range(p, 0, 0.4) * 0.12, logoZ);
    logo.mesh.rotation.z = reduced ? 0 : Math.sin(s * 0.9) * 0.025;
    logoGlow.s.position.set(logoRest.x, logoRest.y + bob, logoZ - 0.1);
    logoGlow.mat.opacity = aO * (0.4 + (reduced ? 0 : 0.18 * Math.sin(s * 3)) + flash * 0.3);
    doomEyeGlow.forEach(
      (g, i) => (g.mat.opacity = aO * (0.6 + (reduced ? 0 : 0.28 * Math.sin(s * 2.2 + i)))),
    );
    thorEyeGlow.forEach((g) => {
      g.mat.opacity =
        bO * Math.min(1, 0.7 + stormK * 0.3 + flash * 0.4 + (reduced ? 0 : 0.1 * Math.sin(s * 5)));
      g.s.scale.setScalar(0.34 + stormK * 0.14);
    });

    // flashes light the whole set: the planes lift, the fog glows, a cool wash covers the screen
    for (const m of [doom.mat, thor.mat])
      (m as THREE_NS.MeshBasicMaterial).color.setScalar(1 + flash * 0.22);
    (flashPlane.material as THREE_NS.MeshBasicMaterial).opacity = flash * 0.06;
    const green = range(p, 0.2, 0.42);
    fogs.forEach((f, i) => {
      f.f.mat.opacity = f.baseOpacity + flash * 0.16;
      f.f.mat.color.set(green < 0.5 ? (i % 2 ? 0x4dd38a : 0x2fa860) : i % 2 ? 0x5a8cff : 0x3a5fc8);
      if (!reduced) {
        f.f.s.position.x = f.baseX + Math.sin(s * 0.12 + f.ph) * 1.2;
        f.f.s.position.y = f.baseY + Math.sin(s * 0.09 + f.ph * 2) * 0.5;
      }
    });
    if (!reduced) {
      for (let i = 0; i < DUST; i++) {
        const y = (dustPos[i * 3 + 1] ?? 0) + 0.004;
        dustPos[i * 3 + 1] = y > 3.5 ? -3.5 : y;
      }
      dustAttr.needsUpdate = true;
    }

    // ---- lightning ------------------------------------------------------------------------------------------
    let drew = false;
    if (bctx && !reduced) {
      bctx.clearRect(0, 0, BOLT_PX, BOLT_PX);
      // sky strikes: one channel per strike, reused for every return stroke of that strike
      const strike =
        storm.f >= calm.f
          ? { ...storm, ev: STRIKES_STORM, off: 100 }
          : { ...calm, ev: STRIKES_CALM, off: 0 };
      if (strike.f > 0.02 && bO > 0.05) {
        const id = strike.id + strike.off;
        if (id !== skyId) {
          skyId = id;
          const r = rng(4000 + id * 977);
          const x0 = -1.8 + r() * 3.6;
          skyBolts = [
            makeBolt(r, [x0, 3.5], [x0 + (r() - 0.5) * 1.6, 0.4 + r() * 1.2], {
              levels: 7,
              forks: 5,
              rough: 0.3,
            }),
            ...(r() < 0.6
              ? [
                  makeBolt(
                    r,
                    [x0 + (r() < 0.5 ? -1.6 : 1.6), 3.5],
                    [x0 + (r() - 0.5) * 3, 1 + r()],
                    { levels: 6, forks: 3 },
                  ),
                ]
              : []),
          ];
        }
        skyBolts.forEach((b) =>
          drawBolt(bctx, b, toPx, 2.6, strike.f * (0.8 + storm.f * 0.2), BLUE),
        );
        drew = true;
      }
      // lightning from Thor's eyes: arcs re-rolled about 7 times a second, flickering in between
      if (bO > 0.05) {
        const slot = Math.floor(s * 7);
        if (slot !== eyeSlot) {
          eyeSlot = slot;
          const r = rng(7000 + slot * 53);
          const n = 1 + Math.round(stormK * 2);
          eyeArcs = [];
          for (const [x, y] of THOR_EYES) {
            const ex = wx(x, meta.thor.w);
            const ey = wy(y, meta.thor.h);
            for (let i = 0; i < n; i++) {
              const ang = Math.PI / 2 + (r() - 0.5) * Math.PI * 1.5;
              const len = 0.6 + r() * (0.5 + stormK * 0.9);
              eyeArcs.push(
                makeBolt(r, [ex, ey], [ex + Math.cos(ang) * len, ey + Math.sin(ang) * len], {
                  levels: 5,
                  forks: 2,
                  rough: 0.32,
                }),
              );
            }
          }
        }
        const flick = 0.45 + 0.55 * Math.abs(Math.sin(s * 19) * Math.sin(s * 7.3 + 1));
        eyeArcs.forEach((a) =>
          drawBolt(bctx, a, toPx, 1.5, bO * (0.3 + 0.7 * stormK) * flick, BLUE),
        );
        drew = true;
      }
      // short green arcs crawling over Doom's emblem
      if (aO > 0.05) {
        const slot = Math.floor(s * 5);
        if (slot !== logoSlot) {
          logoSlot = slot;
          const r = rng(900 + slot * 17);
          logoArcs = [];
          for (let i = 0; i < 2; i++) {
            const a0 = r() * Math.PI * 2;
            const rad = 0.82 * logo.sc;
            const x0 = logoRest.x + Math.cos(a0) * rad;
            const y0 = logoRest.y + Math.sin(a0) * rad;
            logoArcs.push(
              makeBolt(r, [x0, y0], [x0 + (r() - 0.5) * 0.7, y0 + (r() - 0.5) * 0.7], {
                levels: 4,
                forks: 1,
                rough: 0.35,
              }),
            );
          }
        }
        const flick = 0.4 + 0.6 * Math.abs(Math.sin(s * 15) * Math.sin(s * 4.1));
        logoArcs.forEach((a) =>
          drawBolt(bctx, a, (pt) => toPx([pt[0], pt[1] + bob]), 1.1, aO * 0.8 * flick, GREEN),
        );
        drew = true;
      }
    }
    if (drew || lastDrawn) boltTex.needsUpdate = true;
    lastDrawn = drew;

    renderer.render(scene, camera);
    if (!reduced) raf = requestAnimationFrame(frame);
  }

  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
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
      if (!raf && visible) raf = requestAnimationFrame(frame);
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      disposables.forEach((d) => d.dispose());
      Object.values(textures).forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
}
