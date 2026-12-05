import type * as THREE_NS from "three";
import type { SceneHandle } from "./scene3d";

type THREE = typeof THREE_NS;

/**
 * The 3D film set built from your own photos: the characters are cut out (subject lifting) and placed as planes at
 * different depths in a real perspective scene, with the emblem and hammer floating in front, fog drifting in front
 * of and behind them, and lightning drawn as 3D lines. Nothing about either face is altered: only light, lightning and
 * the moving parts are added. Returns null when the assets are missing or WebGL is unavailable.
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
  let textures: Record<"doom" | "logo" | "thor" | "hammer" | "fist", THREE_NS.Texture>;
  try {
    const [doom, logo, thor, hammer, fist] = await Promise.all([
      tex("doom-cut.png"),
      tex("logo.png"),
      tex("thor-cut.png"),
      tex("hammer.png"),
      tex("fist.png"),
    ]);
    textures = { doom, logo, thor, hammer, fist };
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
  const reg = (list: Item[], obj: THREE_NS.Object3D, mat: Item["mat"], base = 1) => (
    list.push({ mat, base, obj }),
    obj
  );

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
  /** A plane for a source image of `iw` by `ih` pixels, placed at depth z and scaled so it looks the same size as at z = 0. */
  const photoPlane = (map: THREE_NS.Texture, iw: number, ih: number, z: number, order: number) => {
    const sc = (CAM_Z - z) / CAM_Z;
    const mat = planeMat(map);
    const m = new T.Mesh(track(new T.PlaneGeometry(iw * K * sc, ih * K * sc)), mat);
    m.position.z = z;
    m.renderOrder = order;
    return { mesh: m, mat, sc };
  };

  // soft round texture for fog and glows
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
    reg(doomItems, g.s, g.mat, 0.8);
    return g;
  });

  // ---- Thor ---------------------------------------------------------------------------------------------------
  const thor = photoPlane(textures.thor, meta.thor.w, meta.thor.h, 0, 10);
  scene.add(thor.mesh);
  reg(thorItems, thor.mesh, thor.mat);
  const hm = meta.hammer;
  const hammerZ = 0.5;
  const hSc = (CAM_Z - hammerZ) / CAM_Z;
  const hammerGroup = new T.Group();
  const hammerPlane = new T.Mesh(
    track(new T.PlaneGeometry(hm.w * K * hSc, hm.h * K * hSc)),
    planeMat(textures.hammer),
  );
  const pivotPx = { x: hm.ox + hm.length * 0.45, y: hm.oy };
  hammerPlane.position.set((hm.w / 2 - pivotPx.x) * K * hSc, -(hm.h / 2 - pivotPx.y) * K * hSc, 0);
  hammerPlane.renderOrder = 12;
  hammerGroup.add(hammerPlane);
  hammerGroup.position.z = hammerZ;
  scene.add(hammerGroup);
  reg(thorItems, hammerGroup, hammerPlane.material as Item["mat"]);
  const hammerRest = new T.Vector3(
    wx(hm.ax + Math.cos(hm.angle) * hm.length * 0.45, meta.thor.w) * hSc,
    wy(hm.ay + Math.sin(hm.angle) * hm.length * 0.45, meta.thor.h) * hSc,
    hammerZ,
  );
  const fist = photoPlane(textures.fist, meta.thor.w, meta.thor.h, hammerZ, 13);
  scene.add(fist.mesh);
  reg(thorItems, fist.mesh, fist.mat);
  const thorEyeGlow = THOR_EYES.map(([x, y]) => {
    const g = sprite(0x8cc8ff, 0.8, 0.4, true, 14);
    g.s.position.set(wx(x, meta.thor.w), wy(y, meta.thor.h), 0.05);
    scene.add(g.s);
    reg(thorItems, g.s, g.mat, 0.9);
    return g;
  });
  const impactRing = new T.Mesh(
    track(new T.RingGeometry(0.95, 1, 64)),
    track(
      new T.MeshBasicMaterial({
        color: 0xbfe0ff,
        transparent: true,
        opacity: 0,
        depthTest: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  impactRing.renderOrder = 15;
  impactRing.position.set(wx(350, meta.thor.w), wy(778, meta.thor.h), 0.6);
  scene.add(impactRing);

  // ---- fog in front of and behind the characters, and dust -------------------------------------------------------
  const fogs = Array.from({ length: 14 }, (_, i) => {
    const front = i % 3 === 0;
    const f = sprite(
      i % 2 ? 0x4dd38a : 0x5a8cff,
      front ? 0.1 : 0.16,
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
    return { f, baseX: f.s.position.x, baseY: f.s.position.y, ph: Math.random() * 6, front };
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
  const dustMat = track(
    new T.PointsMaterial({
      color: 0xcfe6ff,
      size: 0.035,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      depthTest: false,
    }),
  );
  const dust = new T.Points(dustGeo, dustMat);
  dust.renderOrder = 17;
  scene.add(dust);

  // ---- lightning: jagged lines, three slightly offset copies for thickness, additive ------------------------------
  const MAX_SEG = 900;
  const boltGeo = track(new T.BufferGeometry());
  const boltPos = new Float32Array(MAX_SEG * 2 * 3);
  const boltAttr = new T.BufferAttribute(boltPos, 3);
  boltAttr.setUsage(T.DynamicDrawUsage);
  boltGeo.setAttribute("position", boltAttr);
  const boltMat = track(
    new T.LineBasicMaterial({
      color: 0xdcecff,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  const boltCopies = [-0.012, 0, 0.012].map((o) => {
    const l = new T.LineSegments(boltGeo, boltMat);
    l.position.x = o;
    l.renderOrder = 18;
    l.frustumCulled = false;
    scene.add(l);
    return l;
  });
  let segs = 0;
  const addBolt = (
    r: () => number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    z: number,
    depth = 0,
  ) => {
    const n = 11;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const pts: Array<[number, number]> = [[x0, y0]];
    for (let i = 1; i < n; i++) {
      const f = i / n;
      const j = Math.min(0.5, len * 0.2) * (1 - f * 0.4);
      pts.push([x0 + (x1 - x0) * f + (r() - 0.5) * j, y0 + (y1 - y0) * f + (r() - 0.5) * j]);
    }
    pts.push([x1, y1]);
    for (let i = 0; i < pts.length - 1 && segs < MAX_SEG; i++) {
      const a = pts[i] as [number, number];
      const b = pts[i + 1] as [number, number];
      boltPos.set([a[0], a[1], z, b[0], b[1], z], segs * 6);
      segs++;
    }
    if (depth < 1) {
      const fork = pts[3 + Math.floor(r() * 5)] as [number, number];
      const ang = Math.atan2(y1 - y0, x1 - x0) + (r() - 0.5) * 1.5;
      const l = len * (0.25 + r() * 0.25);
      addBolt(
        r,
        fork[0],
        fork[1],
        fork[0] + Math.cos(ang) * l,
        fork[1] + Math.sin(ang) * l,
        z,
        depth + 1,
      );
    }
  };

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
  const flashAt = (t: number, events: number[]) => {
    let a = 0;
    for (const f of events) {
      const k = t - f;
      if (k < 0 || k > 380) continue;
      a = Math.max(a, k < 70 ? k / 70 : k < 150 ? 0.4 : k < 220 ? 1 : 1 - (k - 220) / 160);
    }
    return a;
  };
  // Flashes: sparse early, then one about every 0.56 s in the storm (under 2 per second).
  const LOOP = 11200;
  const EVENTS_CALM = [900, 3800];
  const EVENTS_STORM = Array.from({ length: 20 }, (_, i) => 200 + i * 560);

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
    const tl = (t % LOOP) | 0;
    const stormK = range(p, 0.46, 0.68);
    const flash = reduced
      ? 0
      : Math.max(
          flashAt(tl, EVENTS_CALM) * 0.45,
          stormK > 0.6 ? flashAt(tl, EVENTS_STORM) * stormK * 0.85 : 0,
        );
    const impactT = range(p, 0.68, 0.84);
    const shake = reduced ? 0 : Math.max(0, 1 - Math.abs(range(p, 0.68, 0.76) - 0.08) * 8) * 0.05;

    // camera: push toward Doom, settle for Thor; the layers at different depths give real parallax
    const camZ =
      CAM_Z -
      easeOut(range(p, 0, 0.42)) * 1.5 +
      range(p, 0.42, 0.5) * 1.2 -
      range(p, 0.5, 0.84) * 0.6;
    camera.position.set(
      pointer.sx * 0.4 + (shake ? (Math.random() - 0.5) * shake : 0),
      -pointer.sy * 0.22 + (shake ? (Math.random() - 0.5) * shake : 0),
      camZ,
    );
    camera.lookAt(0, 0, 0);

    // Doom: floating emblem, glow and eyes
    const bob = reduced ? 0 : Math.sin(s * 1.5) * 0.12;
    logo.mesh.position.set(logoRest.x, logoRest.y + bob + range(p, 0, 0.4) * 0.12, logoZ);
    logo.mesh.rotation.z = reduced ? 0 : Math.sin(s * 0.9) * 0.025;
    logoGlow.s.position.set(logoRest.x, logoRest.y + bob, logoZ - 0.1);
    logoGlow.mat.opacity = aO * (0.4 + (reduced ? 0 : 0.18 * Math.sin(s * 3)) + flash * 0.3);
    doomEyeGlow.forEach(
      (g, i) => (g.mat.opacity = aO * (0.65 + (reduced ? 0 : 0.3 * Math.sin(s * 2.2 + i)))),
    );

    // Thor: hammer recall along a curve from off-screen, passing behind the fist
    const tt = reduced ? 1 : easeOut(range(p, 0.5, 0.7));
    const u = 1 - tt;
    const S = new T.Vector3(7.5, 6, -1);
    const C = new T.Vector3(4.6, 0.9, 0.2);
    hammerGroup.position.set(
      u * u * S.x + 2 * u * tt * C.x + tt * tt * hammerRest.x,
      u * u * S.y + 2 * u * tt * C.y + tt * tt * hammerRest.y,
      hammerZ,
    );
    hammerGroup.rotation.z = -hm.angle + (reduced ? 0 : u * Math.PI * 7);
    thorEyeGlow.forEach((g) => {
      const e = Math.min(
        1,
        0.7 + stormK * 0.3 + flash * 0.4 + (reduced ? 0 : 0.1 * Math.sin(s * 5)),
      );
      g.mat.opacity = bO * e;
      g.s.scale.setScalar(0.4 + stormK * 0.22);
    });
    const ring = impactT > 0 && impactT < 1 ? impactT : 0;
    impactRing.scale.setScalar(0.1 + ring * 2.0);
    (impactRing.material as THREE_NS.MeshBasicMaterial).opacity = reduced
      ? 0
      : ring * (1 - ring) * 1.8 * bO;

    // flash: lift the planes slightly and add a cool wash
    const lift = 1 + flash * 0.3;
    for (const m of [doom.mat, thor.mat, fist.mat])
      (m as THREE_NS.MeshBasicMaterial).color.setScalar(lift);
    (flashPlane.material as THREE_NS.MeshBasicMaterial).opacity = flash * 0.07;

    // lightning, redrawn about 16 times a second; fewer and shorter than before
    segs = 0;
    if (!reduced) {
      const id = Math.max(0, Math.floor((tl - 200) / 560));
      if (flash > 0.25 && bO > 0.05) {
        const r = rng(3000 + id * 131);
        addBolt(r, 1.5 + (id % 3) * 0.4, 3.4, 0.9 - (id % 4) * 0.4, 0.7, 0.4);
        addBolt(r, -1.6 + (id % 5) * 0.5, 3.4, -1.0 + (id % 4) * 0.4, 1.4, 0.4);
      }
      if (bO > 0.05) {
        const er = rng(7000 + Math.floor(s * 16) * 53);
        const n = Math.round(1 + stormK * 3);
        for (const [x, y] of THOR_EYES) {
          for (let i = 0; i < n; i++) {
            const ang = Math.PI / 2 + (er() - 0.5) * Math.PI * 1.7;
            const len = 0.4 + er() * (0.5 + stormK * 0.8);
            addBolt(
              er,
              wx(x, meta.thor.w),
              wy(y, meta.thor.h),
              wx(x, meta.thor.w) + Math.cos(ang) * len,
              wy(y, meta.thor.h) + Math.sin(ang) * len,
              0.3,
            );
          }
        }
        // electricity along the hammer handle
        const hr = rng(500 + Math.floor(s * 14) * 31);
        for (let i = 0; i < 2; i++) {
          const a0 = hr() * 0.4;
          const q0 = (a0 - 0.45) * hm.length * K * hSc;
          const q1 = (a0 + 0.3 - 0.45) * hm.length * K * hSc;
          const c = Math.cos(-hm.angle + (reduced ? 0 : u * Math.PI * 7));
          const sn = Math.sin(-hm.angle + (reduced ? 0 : u * Math.PI * 7));
          const px = (q: number, j: number) => hammerGroup.position.x + q * c - j * sn;
          const py = (q: number, j: number) => hammerGroup.position.y + q * sn + j * c;
          addBolt(
            hr,
            px(q0, 0),
            py(q0, 0),
            px(q1, (hr() - 0.5) * 0.1),
            py(q1, (hr() - 0.5) * 0.1),
            0.6,
            1,
          );
        }
      }
      if (aO > 0.05) {
        const gr = rng(900 + Math.floor(s * 14) * 17);
        for (let i = 0; i < 3; i++) {
          const a0 = gr() * Math.PI * 2;
          const rad = 0.82 * logo.sc;
          const x0 = logoRest.x + Math.cos(a0) * rad;
          const y0 = logoRest.y + bob + Math.sin(a0) * rad;
          addBolt(gr, x0, y0, x0 + (gr() - 0.5) * 0.6, y0 + (gr() - 0.5) * 0.6, logoZ + 0.1, 1);
        }
        boltMat.color.set(bO > aO ? 0xdcecff : 0xcfffd8);
      }
    }
    boltGeo.setDrawRange(0, segs * 2);
    boltAttr.needsUpdate = true;
    boltMat.opacity = reduced ? 0 : 0.5 + 0.4 * Math.max(flash, 0.4);

    // fog drifts; dust rises
    if (!reduced) {
      for (const f of fogs) {
        f.f.s.position.x = f.baseX + Math.sin(s * 0.12 + f.ph) * 1.2;
        f.f.s.position.y = f.baseY + Math.sin(s * 0.09 + f.ph * 2) * 0.5;
      }
      for (let i = 0; i < DUST; i++) {
        const y = (dustPos[i * 3 + 1] ?? 0) + 0.004;
        dustPos[i * 3 + 1] = y > 3.5 ? -3.5 : y;
      }
      dustAttr.needsUpdate = true;
    }
    const green = range(p, 0.2, 0.42);
    fogs.forEach((f, i) =>
      f.f.mat.color.set(green < 0.5 ? (i % 2 ? 0x4dd38a : 0x2fa860) : i % 2 ? 0x5a8cff : 0x3a5fc8),
    );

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
      boltCopies.length = 0;
    },
  };
}
