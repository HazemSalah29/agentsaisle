import type * as THREE_NS from "three";
import {
  BLUE,
  GREEN,
  drawBolt,
  flicker,
  makeBolt,
  type Palette,
  type Pt,
  type Stroke,
} from "./lightning";

/**
 * Layered 3D film engine. Each scene is a transparent cut-out placed as a plane in a perspective scene, so the
 * camera and the pointer give real parallax between layers: backdrop fog behind, the character, a floating part in
 * front, fog and dust in front of everything, and fractal lightning drawn on an additive layer.
 * Config-driven: you describe scenes, the engine does the rest. It never alters an image except to light it.
 */
export interface FilmFloat {
  /** Transparent PNG of the part (an emblem, a prop) under `base`. */
  image: string;
  /** Where it sits in the subject's source image, in pixels: x, y, width, height. */
  box: [number, number, number, number];
  /** Depth in front of the subject, default 0.75. */
  z?: number;
  /** Bob height in world units, default 0.12. */
  bob?: number;
  /** Extra rise (world units) while the scene is in, default 0. */
  rise?: number;
  /** A soft glow behind the part. */
  glow?: { color: number; size?: number };
  /** Short arcs crawling over the part, in the scene's lightning palette. */
  arcs?: boolean;
}
export interface FilmScene {
  id: string;
  /** Transparent PNG of the subject, path under `base`. */
  image: string;
  /** Source size in pixels. */
  size: [number, number];
  /** Scroll ranges 0..1: in start, in end, out start, out end. A zero-width fade is a hard cut. */
  range: [number, number, number, number];
  palette: "blue" | "green";
  /** Eye or emitter positions in source pixels (glow and optional eye lightning). */
  eyes?: Array<[number, number]>;
  /** World size of each eye glow. Default follows the spacing between the first two eyes. */
  glow?: number;
  float?: FilmFloat;
  /** 0..1 strengths. Sky strikes need `sky` (1 is a strike every 1.8 s); arcs out of the eyes need `eyes`. */
  lightning?: { sky?: number; eyes?: number };
}
export interface FilmConfig {
  scenes: FilmScene[];
  /** World height of a photo plane, default 5.4. */
  planeHeight?: number;
  /** Camera moves along the scroll: dz is the change in distance over the range (negative moves closer). */
  camera?: Array<{ range: [number, number]; dz: number; ease?: boolean }>;
}
export interface FilmHandle {
  setProgress(p: number): void;
  setPointer(x: number, y: number): void;
  dispose(): void;
}

type THREE = typeof THREE_NS;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// A zero-width fade is a hard cut: 0 before it, 1 from there on.
const range = (p: number, a: number, b: number) =>
  b <= a ? (p >= b ? 1 : 0) : clamp((p - a) / (b - a));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Opacity of a scene at scroll position p (the same rule `film-check` samples). */
export function sceneOpacity(r: FilmScene["range"], p: number) {
  return range(p, r[0], r[1]) * (1 - range(p, r[2], r[3]));
}

const WORLD = 7.2;
const PX = 1024;
const toPx = ([x, y]: Pt): Pt => [(x + WORLD / 2) * (PX / WORLD), (WORLD / 2 - y) * (PX / WORLD)];
const PAL: Record<FilmScene["palette"], Palette> = { blue: BLUE, green: GREEN };
const FOG: Record<FilmScene["palette"], [number, number]> = {
  blue: [0x5a8cff, 0x3a5fc8],
  green: [0x4dd38a, 0x2fa860],
};
const CAM_Z = 9.2;

export async function createFilm(opts: {
  canvas: HTMLCanvasElement;
  reduced: boolean;
  base: string;
  config: FilmConfig;
}): Promise<FilmHandle | null> {
  const { canvas, reduced, base, config } = opts;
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
  const disposables: Array<{ dispose(): void }> = [];
  const track = <X extends { dispose(): void }>(x: X): X => (disposables.push(x), x);
  const load = async (file: string) => {
    const t = track(await loader.loadAsync(`${base}/${file}`));
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 60);
  const PH = config.planeHeight ?? 5.4;
  const first = config.scenes[0];
  if (!first) return null;
  const K = PH / first.size[1];
  const wx = (ix: number, iw: number) => (ix - iw / 2) * K;
  const wy = (iy: number, ih: number) => (ih / 2 - iy) * K;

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

  // ---- scenes ----------------------------------------------------------------------------------------------------
  interface Built {
    def: FilmScene;
    plane: THREE_NS.Mesh;
    mat: THREE_NS.MeshBasicMaterial;
    float?: {
      def: FilmFloat;
      mesh: THREE_NS.Mesh;
      mat: THREE_NS.MeshBasicMaterial;
      rest: THREE_NS.Vector3;
      z: number;
      sc: number;
      radius: number;
      glow?: { s: THREE_NS.Sprite; mat: THREE_NS.SpriteMaterial };
    };
    glows: Array<{ s: THREE_NS.Sprite; mat: THREE_NS.SpriteMaterial }>;
    glowSize: number;
    strikes: number[];
    skyId: number;
    sky: Stroke[][];
    eyeSlot: number;
    eyeArcs: Stroke[][];
    arcSlot: number;
    arcs: Stroke[][];
  }
  const built: Built[] = [];
  try {
    for (const [i, def] of config.scenes.entries()) {
      const [iw, ih] = def.size;
      const mat = track(
        new T.MeshBasicMaterial({
          map: await load(def.image),
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const plane = new T.Mesh(track(new T.PlaneGeometry(iw * K, ih * K)), mat);
      plane.renderOrder = 10;
      scene.add(plane);
      let float: Built["float"];
      if (def.float) {
        const [bx, by, bw, bh] = def.float.box;
        const z = def.float.z ?? 0.75;
        const sc = (CAM_Z - z) / CAM_Z;
        const fmat = track(
          new T.MeshBasicMaterial({
            map: await load(def.float.image),
            transparent: true,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
          }),
        );
        const mesh = new T.Mesh(track(new T.PlaneGeometry(bw * K * sc, bh * K * sc)), fmat);
        mesh.renderOrder = 12;
        scene.add(mesh);
        let glow: { s: THREE_NS.Sprite; mat: THREE_NS.SpriteMaterial } | undefined;
        if (def.float.glow) {
          glow = sprite(def.float.glow.color, 0.5, def.float.glow.size ?? 4.2, true, 11);
          scene.add(glow.s);
        }
        float = {
          def: def.float,
          mesh,
          mat: fmat,
          rest: new T.Vector3(wx(bx + bw / 2, iw) * sc, wy(by + bh / 2, ih) * sc, z),
          z,
          sc,
          radius: bw * K * sc * 0.5 * 0.98,
          glow,
        };
      }
      // glow size follows the eye spacing so close-set eyes do not merge into one blob
      const eyes = def.eyes ?? [];
      const gap =
        eyes.length > 1
          ? Math.hypot(
              (eyes[0]?.[0] ?? 0) - (eyes[1]?.[0] ?? 0),
              (eyes[0]?.[1] ?? 0) - (eyes[1]?.[1] ?? 0),
            ) * K
          : 0.5;
      const glowSize = def.glow ?? Math.min(0.38, Math.max(0.12, gap * 0.8));
      const glows = eyes.map(([x, y]) => {
        const g = sprite(def.palette === "green" ? 0x7dff7a : 0x8cc8ff, 0.6, glowSize, true, 14);
        g.s.position.set(wx(x, iw), wy(y, ih), 0.05);
        scene.add(g.s);
        return g;
      });
      const strength = def.lightning?.sky ?? 0;
      const interval = strength > 0 ? 1800 / strength : 0;
      const strikes =
        strength > 0 ? Array.from({ length: 10 }, (_, n) => 400 + i * 700 + n * interval) : [];
      built.push({
        def,
        plane,
        mat,
        float,
        glows,
        glowSize,
        strikes,
        skyId: -1,
        sky: [],
        eyeSlot: -1,
        eyeArcs: [],
        arcSlot: -1,
        arcs: [],
      });
    }
  } catch {
    disposables.forEach((d) => d.dispose());
    renderer.dispose();
    return null;
  }

  // fog in front of and behind, and dust
  const fogs = Array.from({ length: 14 }, (_, i) => {
    const front = i % 3 === 0;
    const base0 = front ? 0.1 : 0.16;
    const f = sprite(0x5a8cff, base0, 5 + (i % 4) * 1.4, false, front ? 16 : 5);
    f.s.position.set(
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 5,
      front ? 1.6 : -2.5 - Math.random() * 2,
    );
    scene.add(f.s);
    return { f, x: f.s.position.x, y: f.s.position.y, ph: Math.random() * 6, base0 };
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

  // lightning layer
  const boltCanvas = document.createElement("canvas");
  boltCanvas.width = boltCanvas.height = PX;
  const bctx = boltCanvas.getContext("2d");
  const boltTex = track(new T.CanvasTexture(boltCanvas));
  const boltPlane = new T.Mesh(
    track(new T.PlaneGeometry(WORLD, WORLD)),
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
  const wash = new T.Mesh(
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
  wash.renderOrder = 19;
  wash.position.z = 3;
  scene.add(wash);

  // ---- loop --------------------------------------------------------------------------------------------------------
  let progress = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let raf = 0;
  let visible = true;
  let lastDrawn = false;
  const t0 = performance.now();
  const LOOP = 36000;
  const moves = config.camera ?? [
    { range: [0, first.range[3]] as [number, number], dz: -1.4, ease: true },
  ];

  function frame() {
    raf = 0;
    if (!visible) return;
    const t = performance.now() - t0;
    const s = t / 1000;
    const tl = t % LOOP;
    const p = progress;
    pointer.sx += (pointer.x - pointer.sx) * 0.06;
    pointer.sy += (pointer.y - pointer.sy) * 0.06;

    let camZ = CAM_Z;
    for (const m of moves)
      camZ +=
        (m.ease ? easeOut(range(p, m.range[0], m.range[1])) : range(p, m.range[0], m.range[1])) *
        m.dz;
    camera.position.set(pointer.sx * 0.4, -pointer.sy * 0.22, camZ);
    camera.lookAt(0, 0, 0);

    let flash = 0;
    let dominant = built[0]!;
    let domO = -1;
    bctx?.clearRect(0, 0, PX, PX);
    let drew = false;

    for (const b of built) {
      const o = sceneOpacity(b.def.range, p);
      b.plane.visible = o > 0.01;
      b.mat.opacity = o;
      if (o > domO) {
        domO = o;
        dominant = b;
      }
      const lt = b.def.lightning;
      // how far into this scene's storm we are: 0 just after it fades in, 1 once it has built up
      const k = range(p, b.def.range[1] + 0.04, b.def.range[1] + 0.26);
      const pal = PAL[b.def.palette];
      let myFlash = 0;

      if (b.float) {
        const f = b.float;
        f.mesh.visible = o > 0.01;
        f.mat.opacity = o;
        const bob = reduced ? 0 : Math.sin(s * 1.5) * (f.def.bob ?? 0.12);
        const rise = (f.def.rise ?? 0) * range(p, b.def.range[0], b.def.range[2]);
        f.mesh.position.set(f.rest.x, f.rest.y + bob + rise, f.z);
        f.mesh.rotation.z = reduced ? 0 : Math.sin(s * 0.9) * 0.025;
        if (f.glow) {
          f.glow.s.visible = o > 0.01;
          f.glow.s.position.set(f.rest.x, f.rest.y + bob + rise, f.z - 0.1);
          f.glow.mat.opacity = o * (0.4 + (reduced ? 0 : 0.18 * Math.sin(s * 3)) + flash * 0.3);
        }
        if (!reduced && f.def.arcs && o > 0.05 && bctx) {
          const slot = Math.floor(s * 5);
          if (slot !== b.arcSlot) {
            b.arcSlot = slot;
            const r = rng(900 + slot * 17);
            const a0 = r() * Math.PI * 2;
            const x0 = f.rest.x + Math.cos(a0) * f.radius;
            const y0 = f.rest.y + Math.sin(a0) * f.radius;
            b.arcs = [
              makeBolt(r, [x0, y0], [x0 + (r() - 0.5) * 0.7, y0 + (r() - 0.5) * 0.7], {
                levels: 4,
                forks: 1,
                rough: 0.35,
              }),
            ];
          }
          const flick = 0.4 + 0.6 * Math.abs(Math.sin(s * 15) * Math.sin(s * 4.1));
          b.arcs.forEach((a) =>
            drawBolt(bctx, a, (pt) => toPx([pt[0], pt[1] + bob + rise]), 1.1, o * 0.4 * flick, pal),
          );
          drew = true;
        }
      }

      // sky strikes: one channel per strike, reused for every return stroke of that strike. Early in the scene only
      // every other strike fires and they are dimmer; the storm builds to the full rate.
      if (!reduced && lt?.sky && o > 0.05 && bctx) {
        let best = 0;
        let id = -1;
        b.strikes.forEach((st, n) => {
          if (k < 0.4 && n % 2 === 1) return;
          const f = flicker(tl - st);
          if (f > best) {
            best = f;
            id = n;
          }
        });
        if (best > 0.02) {
          if (id !== b.skyId) {
            b.skyId = id;
            const r = rng(4000 + id * 977 + b.def.id.length);
            const x0 = -1.8 + r() * 3.6;
            b.sky = [
              makeBolt(r, [x0, 3.5], [x0 + (r() - 0.5) * 1.6, 0.4 + r() * 1.2], {
                levels: 7,
                forks: 5,
                rough: 0.3,
              }),
            ];
            if (r() < 0.6)
              b.sky.push(
                makeBolt(r, [x0 + (r() < 0.5 ? -1.6 : 1.6), 3.5], [x0 + (r() - 0.5) * 3, 1 + r()], {
                  levels: 6,
                  forks: 3,
                }),
              );
          }
          b.sky.forEach((st) => drawBolt(bctx, st, toPx, 2.6, best * 0.5 * o, pal));
          myFlash = best * lt.sky * (k < 0.4 ? 0.5 : k);
          drew = true;
        }
      }

      // lightning out of the eyes: arcs re-rolled about 7 times a second, flickering in between; two per eye at the peak
      const eyeStrength = lt?.eyes ?? 0;
      if (!reduced && eyeStrength > 0 && b.def.eyes && o > 0.05 && bctx) {
        const slot = Math.floor(s * 7);
        if (slot !== b.eyeSlot) {
          b.eyeSlot = slot;
          const r = rng(7000 + slot * 53);
          const n = k > 0.6 ? 2 : 1;
          b.eyeArcs = [];
          for (const [x, y] of b.def.eyes) {
            const ex = wx(x, b.def.size[0]);
            const ey = wy(y, b.def.size[1]);
            for (let a = 0; a < n; a++) {
              const ang = Math.PI / 2 + (r() - 0.5) * Math.PI * 1.5;
              const len = 0.5 + r() * (0.35 + eyeStrength * k * 0.55);
              b.eyeArcs.push(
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
        b.eyeArcs.forEach((a) =>
          drawBolt(bctx, a, toPx, 1.5, o * (0.15 + 0.35 * eyeStrength * k) * flick, pal),
        );
        drew = true;
      }

      const grow = eyeStrength > 0 ? 1 + 0.4 * k : 1;
      b.glows.forEach((g, i) => {
        g.s.visible = o > 0.01;
        g.s.scale.setScalar(b.glowSize * grow);
        g.mat.opacity =
          o *
          Math.min(
            0.7,
            0.45 + 0.15 * k + myFlash * 0.3 + (reduced ? 0 : 0.1 * Math.sin(s * 2.2 + i)),
          );
      });
      flash = Math.max(flash, myFlash);
    }

    // flashes light the whole set: the planes lift a little, the fog glows, a cool wash covers the screen
    for (const b of built) b.mat.color.setScalar(1 + flash * 0.11);
    (wash.material as THREE_NS.MeshBasicMaterial).opacity = flash * 0.03;
    fogs.forEach((f, i) => {
      f.f.mat.opacity = f.base0 + flash * 0.08;
      f.f.mat.color.set(FOG[dominant.def.palette][i % 2] ?? 0x5a8cff);
      if (!reduced) {
        f.f.s.position.x = f.x + Math.sin(s * 0.12 + f.ph) * 1.2;
        f.f.s.position.y = f.y + Math.sin(s * 0.09 + f.ph * 2) * 0.5;
      }
    });
    if (!reduced) {
      for (let i = 0; i < DUST; i++) {
        const y = (dustPos[i * 3 + 1] ?? 0) + 0.004;
        dustPos[i * 3 + 1] = y > 3.5 ? -3.5 : y;
      }
      dustAttr.needsUpdate = true;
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
      renderer.dispose();
    },
  };
}
