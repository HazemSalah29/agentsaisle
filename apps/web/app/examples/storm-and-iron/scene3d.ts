import type * as THREE_NS from "three";
import { LICENSED_ART } from "./art";

type THREE = typeof THREE_NS;

export interface SceneHandle {
  /** Scroll progress 0..1 of the film. */
  setProgress(p: number): void;
  setPointer(x: number, y: number): void;
  dispose(): void;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  reduced: boolean;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const range = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
/** The skill's ease-out (premium enter curve) approximated as a quartic ease-out. */
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

/**
 * The 3D film set: two original characters built from primitives, a recalled hammer, drifting dust and lightning.
 * three.js is imported on demand so the first paint is never blocked. Returns null when WebGL is unavailable.
 */
export async function createScene({ canvas, reduced }: SceneOptions): Promise<SceneHandle | null> {
  const T: THREE = await import("three");
  const { RoundedBoxGeometry } =
    await import("three/examples/jsm/geometries/RoundedBoxGeometry.js");
  const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");

  let renderer: THREE_NS.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  // A neutral studio environment gives the metals something to reflect; without it they render black.
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  scene.fog = new T.FogExp2(0x040a07, 0.06);
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 60);
  camera.position.set(0, 1.4, 9);

  const disposables: Array<{ dispose(): void }> = [];
  const track = <X extends { dispose(): void }>(x: X): X => (disposables.push(x), x);

  const steel = track(
    new T.MeshStandardMaterial({ color: 0x9aa7ac, metalness: 0.75, roughness: 0.35 }),
  );
  const steelW = track(steel.clone());
  const steelH = track(steel.clone());
  const darkSteelW = track(
    new T.MeshStandardMaterial({ color: 0x4a565b, metalness: 0.7, roughness: 0.45 }),
  );
  const darkSteel = track(
    new T.MeshStandardMaterial({ color: 0x4a565b, metalness: 0.7, roughness: 0.45 }),
  );
  const cloakMat = track(
    new T.MeshStandardMaterial({ color: 0x24633d, roughness: 0.85, side: T.DoubleSide }),
  );
  const void_ = track(new T.MeshBasicMaterial({ color: 0x020405 }));
  const skin = track(new T.MeshStandardMaterial({ color: 0xc99d7c, roughness: 0.75 }));
  const hairMat = track(new T.MeshStandardMaterial({ color: 0xb8913f, roughness: 0.6 }));
  const capeMat = track(
    new T.MeshStandardMaterial({ color: 0x8a1f27, roughness: 0.8, side: T.DoubleSide }),
  );
  const leather = track(new T.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.8 }));
  const greenGlow = track(new T.MeshBasicMaterial({ color: 0x8dff7a }));
  const eyeMat = track(new T.MeshBasicMaterial({ color: 0xcfeaff, transparent: true }));

  const mesh = (g: THREE_NS.BufferGeometry, m: THREE_NS.Material) => new T.Mesh(track(g), m);

  // ---- lights ------------------------------------------------------------------------------------------------
  scene.add(new T.AmbientLight(0x6f8f86, 0.55));
  const key = new T.DirectionalLight(0xbfe8ff, 1.3);
  key.position.set(3, 5, 5);
  scene.add(key);
  const rim = new T.DirectionalLight(0x4cff8a, 2.4);
  rim.position.set(-4, 3, -3);
  scene.add(rim);
  const flashLight = new T.PointLight(0xaed8ff, 0, 30);
  flashLight.position.set(0, 5, 2);
  scene.add(flashLight);

  // ---- tyrant ------------------------------------------------------------------------------------------------
  const tyrant = new T.Group();
  const cloak = mesh(
    new T.LatheGeometry(
      [
        [1.9, -1.9],
        [1.7, -0.8],
        [1.3, 0.4],
        [0.95, 1.1],
        [0.78, 1.7],
        [0.5, 2.1],
        [0.06, 2.3],
      ].map(([x, y]) => new T.Vector2(x, y)),
      48,
      0.62,
      Math.PI * 2 - 1.24,
    ),
    cloakMat,
  );
  tyrant.add(cloak);
  const hollow = mesh(new T.SphereGeometry(0.6, 32, 24), void_);
  hollow.position.set(0, 1.55, 0.02);
  tyrant.add(hollow);
  const mask = mesh(new RoundedBoxGeometry(0.78, 1.0, 0.38, 5, 0.14), steel);
  mask.position.set(0, 1.5, 0.55);
  tyrant.add(mask);
  const nose = mesh(new T.BoxGeometry(0.07, 0.34, 0.1), darkSteel);
  nose.position.set(0, 1.42, 0.78);
  tyrant.add(nose);
  const mouth = mesh(new T.BoxGeometry(0.3, 0.035, 0.06), darkSteel);
  mouth.position.set(0, 1.12, 0.76);
  tyrant.add(mouth);
  for (const sx of [-1, 1]) {
    const eye = mesh(new T.BoxGeometry(0.2, 0.05, 0.05), greenGlow);
    eye.position.set(0.2 * sx, 1.62, 0.77);
    eye.rotation.z = -0.18 * sx;
    tyrant.add(eye);
    const sh = mesh(new T.SphereGeometry(0.62, 28, 20), steel);
    sh.scale.set(1, 0.55, 0.85);
    sh.position.set(1.05 * sx, 0.55, 0.05);
    tyrant.add(sh);
    for (const rx of [-0.25, 0.25]) {
      const rivet = mesh(new T.SphereGeometry(0.045, 10, 8), darkSteel);
      rivet.position.set(1.05 * sx + rx, 0.82, 0.5);
      tyrant.add(rivet);
    }
  }
  const chest = mesh(new T.CylinderGeometry(0.78, 1.0, 1.1, 32), steel);
  chest.position.set(0, 0.2, 0);
  tyrant.add(chest);
  const tabard = mesh(new T.BoxGeometry(0.8, 1.9, 0.1), cloakMat);
  tabard.position.set(0, -0.9, 0.9);
  tyrant.add(tabard);
  const eyeLightG = new T.PointLight(0x55ff77, 2.5, 6);
  eyeLightG.position.set(0, 1.62, 1.4);
  tyrant.add(eyeLightG);
  tyrant.position.y = -0.2;
  scene.add(tyrant);

  // ---- warden ------------------------------------------------------------------------------------------------
  const warden = new T.Group();
  const torso = mesh(new T.CylinderGeometry(0.62, 0.78, 1.9, 32), steelW);
  torso.position.y = 0.2;
  warden.add(torso);
  for (const [x, y] of [
    [-0.25, 0.7],
    [0.25, 0.7],
    [0, 0.25],
  ] as const) {
    const disc = mesh(new T.CylinderGeometry(0.17, 0.17, 0.06, 24), darkSteelW);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(x, y, 0.68);
    warden.add(disc);
  }
  const capeGeo = track(new T.PlaneGeometry(2.3, 2.9, 14, 14));
  const capePos = capeGeo.getAttribute("position") as THREE_NS.BufferAttribute;
  for (let i = 0; i < capePos.count; i++)
    capePos.setX(i, capePos.getX(i) * (0.55 + (0.55 * (1.45 - capePos.getY(i))) / 2.9));
  const capeBase = Float32Array.from(capePos.array as ArrayLike<number>);
  const cape = new T.Mesh(capeGeo, capeMat);
  cape.position.set(0, 0.1, -0.7);
  warden.add(cape);
  const head = mesh(new T.SphereGeometry(0.4, 32, 24), skin);
  head.position.set(0, 1.55, 0.05);
  head.scale.set(0.92, 1.08, 1);
  warden.add(head);
  const hair = mesh(new T.CapsuleGeometry(0.42, 0.95, 6, 16), hairMat);
  hair.position.set(0, 1.3, -0.3);
  hair.scale.set(0.95, 1, 0.65);
  warden.add(hair);
  const beard = mesh(new T.SphereGeometry(0.3, 20, 16), hairMat);
  beard.position.set(0, 1.28, 0.28);
  beard.scale.set(0.9, 0.8, 0.7);
  warden.add(beard);
  for (const sx of [-1, 1]) {
    const eye = new T.Mesh(track(new T.SphereGeometry(0.055, 12, 10)), eyeMat);
    eye.position.set(0.15 * sx, 1.6, 0.4);
    warden.add(eye);
    const pauldron = mesh(new T.SphereGeometry(0.46, 24, 18), steelW);
    pauldron.scale.set(1, 0.7, 0.9);
    pauldron.position.set(0.88 * sx, 0.98, 0);
    warden.add(pauldron);
  }
  const arm = mesh(new T.CapsuleGeometry(0.17, 1.15, 6, 12), darkSteelW);
  arm.position.set(1.2, 1.55, 0.1);
  arm.rotation.z = -0.55;
  warden.add(arm);
  const hand = mesh(new T.SphereGeometry(0.17, 16, 12), skin);
  hand.position.set(1.52, 2.15, 0.1);
  warden.add(hand);
  const armDown = mesh(new T.CapsuleGeometry(0.17, 1.0, 6, 12), darkSteelW);
  armDown.position.set(-1.0, 0.45, 0.05);
  armDown.rotation.z = 0.12;
  warden.add(armDown);
  const eyeLightB = new T.PointLight(0x9fd4ff, 0, 6);
  eyeLightB.position.set(0, 1.6, 1.4);
  warden.add(eyeLightB);
  warden.position.y = -0.7;
  scene.add(warden);

  // hammer: starts far away, flies to the raised hand
  const hammer = new T.Group();
  const hHead = mesh(new T.BoxGeometry(0.95, 0.58, 0.58), steelH);
  hHead.position.y = 0.55;
  const hHandle = mesh(new T.CylinderGeometry(0.06, 0.06, 1.2, 12), leather);
  hammer.add(hHead, hHandle);
  const hammerGlow = track(
    new T.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0 }),
  );
  const glowBox = mesh(new T.BoxGeometry(1.0, 0.63, 0.63), hammerGlow);
  glowBox.position.y = 0.55;
  hammer.add(glowBox);
  scene.add(hammer);
  const handWorld = new T.Vector3();
  const shock = mesh(
    new T.RingGeometry(0.9, 1.0, 64),
    track(
      new T.MeshBasicMaterial({
        color: 0x9fd4ff,
        transparent: true,
        opacity: 0,
        side: T.DoubleSide,
      }),
    ),
  );
  scene.add(shock);

  // ---- licensed art (optional): textured planes replace the procedural figures --------------------------------
  const loader = new T.TextureLoader();
  const planes: Array<{ group: THREE_NS.Object3D; replace: THREE_NS.Object3D }> = [];
  const billboard = (
    url: string,
    height: number,
    target: THREE_NS.Object3D,
    replace: THREE_NS.Object3D,
  ) => {
    loader.load(url, (tex) => {
      tex.colorSpace = T.SRGBColorSpace;
      const img = tex.image as { width: number; height: number };
      const plane = new T.Mesh(
        track(new T.PlaneGeometry((height * img.width) / img.height, height)),
        track(new T.MeshBasicMaterial({ map: tex, transparent: true })),
      );
      plane.position.y = height / 2 - 1.2;
      target.add(plane);
      replace.visible = false;
      planes.push({ group: plane, replace });
    });
  };
  if (LICENSED_ART.tyrant) {
    tyrant.traverse((o) => ((o as THREE_NS.Mesh).isMesh ? (o.visible = false) : undefined));
    billboard(LICENSED_ART.tyrant, 4.4, tyrant, cloak);
  }
  if (LICENSED_ART.warden) {
    warden.traverse((o) => ((o as THREE_NS.Mesh).isMesh ? (o.visible = false) : undefined));
    billboard(LICENSED_ART.warden, 4.4, warden, torso);
  }
  if (LICENSED_ART.hammer) {
    hHead.visible = hHandle.visible = false;
    billboard(LICENSED_ART.hammer, 1.6, hammer, hHead);
  }

  // ---- licensed 3D models (optional): .glb files you supply replace the procedural figures -------------------------
  const loadModel = async (
    url: string,
    height: number,
    parent: THREE_NS.Object3D,
    baseY: number,
  ) => {
    try {
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const gltf = await new GLTFLoader().loadAsync(url);
      const model = gltf.scene;
      const box = new T.Box3().setFromObject(model);
      const size = box.getSize(new T.Vector3());
      const k = height / (size.y || 1);
      model.scale.setScalar(k);
      const c = box.getCenter(new T.Vector3());
      model.position.set(-c.x * k, baseY - box.min.y * k, -c.z * k);
      parent.traverse((o) => ((o as THREE_NS.Mesh).isMesh ? (o.visible = false) : undefined));
      parent.add(model);
      model.traverse((o) => {
        const mat = (o as THREE_NS.Mesh).material;
        if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => (x.userData.own = true));
      });
    } catch {
      /* the file is missing or unreadable: keep the procedural figure */
    }
  };
  if (LICENSED_ART.tyrantModel) void loadModel(LICENSED_ART.tyrantModel, 4.2, tyrant, -1.9);
  if (LICENSED_ART.wardenModel) void loadModel(LICENSED_ART.wardenModel, 4.2, warden, -1.9);
  if (LICENSED_ART.hammerModel) void loadModel(LICENSED_ART.hammerModel, 1.6, hammer, -0.4);

  // ---- dust and lightning ------------------------------------------------------------------------------------
  const DUST = 260;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 14;
    dustPos[i * 3 + 1] = Math.random() * 7 - 1.5;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
  }
  const dustGeo = track(new T.BufferGeometry());
  const dustAttr = new T.BufferAttribute(dustPos, 3);
  dustGeo.setAttribute("position", dustAttr);
  const dustMat = track(
    new T.PointsMaterial({
      color: 0xcfe6ff,
      size: 0.03,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  scene.add(new T.Points(dustGeo, dustMat));

  const bolts: Array<{ line: THREE_NS.Line; at: number }> = [];
  const makeBolt = (x: number, z: number) => {
    const pts: THREE_NS.Vector3[] = [];
    let cx = x;
    for (let y = 7; y > -2; y -= 0.7) {
      cx += (Math.random() - 0.5) * 0.9;
      pts.push(new T.Vector3(cx, y, z));
    }
    const mat = track(new T.LineBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0 }));
    const line = new T.Line(track(new T.BufferGeometry().setFromPoints(pts)), mat);
    scene.add(line);
    return line;
  };
  [-4.2, 3.8, 0.4].forEach((x, i) => bolts.push({ line: makeBolt(x, -3 - i), at: 0.4 + i * 1.5 }));

  // ---- loop --------------------------------------------------------------------------------------------------
  let progress = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let raf = 0;
  let visible = true;
  const clock = new T.Clock();

  const fade = (g: THREE_NS.Object3D, o: number) => {
    g.visible = o > 0.01;
    g.traverse((n) => {
      const mat = (n as THREE_NS.Mesh).material as THREE_NS.Material | undefined;
      if (mat && !(mat as THREE_NS.Material & { userData: { keep?: boolean } }).userData.keep) {
        mat.transparent = o < 0.999 || mat.transparent;
        mat.opacity = o;
      }
    });
  };
  eyeMat.userData.keep = true;
  hammerGlow.userData.keep = true;

  function frame() {
    raf = 0;
    if (!visible) return;
    const t = clock.getElapsedTime();
    const p = progress;
    pointer.sx += (pointer.x - pointer.sx) * 0.06;
    pointer.sy += (pointer.y - pointer.sy) * 0.06;

    // camera: push in on the tyrant, then settle wide for the warden
    const push = easeOut(range(p, 0, 0.38));
    camera.position.set(
      pointer.sx * 0.25,
      1.5 + pointer.sy * -0.12,
      9.2 - push * 1.5 + range(p, 0.38, 0.5) * 1.5,
    );
    camera.lookAt(0, 0.9, 0);

    // scene A
    const aO = 1 - range(p, 0.26, 0.38);
    fade(tyrant, aO);
    tyrant.rotation.y = pointer.sx * 0.35;
    tyrant.rotation.x = pointer.sy * 0.12;
    eyeLightG.intensity = 2.5 * aO * (reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 3));

    // scene B
    const bIn = range(p, 0.3, 0.44);
    const bOut = 1 - range(p, 0.8, 0.9);
    const bO = bIn * bOut;
    fade(warden, bO);
    warden.position.y = -0.7 + (1 - easeOut(bIn)) * -1.0;
    warden.rotation.y = pointer.sx * 0.2;
    const eyes = 0.1 + 0.9 * range(p, 0.4, 0.68);
    eyeMat.opacity = bO * eyes;
    eyeLightB.intensity = 3.5 * eyes * bO;

    // hammer recall
    warden.updateMatrixWorld(true);
    hand.getWorldPosition(handWorld);
    const th = easeOut(range(p, 0.5, 0.68));
    hammer.visible = bO > 0.01;
    hammer.position.set(
      handWorld.x + 0.02 + (1 - th) * 9,
      handWorld.y - 0.55 + (1 - th) * 7,
      handWorld.z + (1 - th) * -2,
    );
    hammer.rotation.z = reduced ? -0.2 : (1 - th) * Math.PI * 7 - 0.2;
    const impact = Math.max(0, 1 - Math.abs(range(p, 0.66, 0.78) - 0.1) * 6);
    hammerGlow.opacity = reduced ? 0 : impact * 0.7 * bO;
    const ringT = range(p, 0.67, 0.84);
    shock.position.copy(handWorld);
    shock.scale.setScalar(0.25 + ringT * 2.2);
    (shock.material as THREE_NS.MeshBasicMaterial).opacity =
      (ringT > 0 && ringT < 1 ? 0.8 * (1 - ringT) : 0) * bO;
    key.intensity = 1.3 + (reduced ? 0 : impact * 3);

    // cape wave (CPU, 225 vertices)
    if (!reduced && bO > 0.01) {
      for (let i = 0; i < capePos.count; i++) {
        const x = capeBase[i * 3] ?? 0;
        const y = capeBase[i * 3 + 1] ?? 0;
        capePos.setZ(i, Math.sin(t * 1.6 + y * 1.4 + x) * 0.12 * (1.5 - y / 1.5));
      }
      capePos.needsUpdate = true;
    }

    // dust drift
    if (!reduced) {
      for (let i = 0; i < DUST; i++) {
        const y = (dustPos[i * 3 + 1] ?? 0) + 0.0035;
        dustPos[i * 3 + 1] = y > 5.5 ? -1.5 : y;
      }
      dustAttr.needsUpdate = true;
    }

    // lightning: three staggered bolts, one flash each every 4.5 s (far under 3 per second); none when reduced
    let flash = 0;
    for (const b of bolts) {
      const k = reduced ? -1 : (t - b.at) % 4.5;
      const on = k >= 0 && k < 0.45 && p > 0.28 ? (k < 0.1 || (k > 0.2 && k < 0.3) ? 1 : 0.25) : 0;
      (b.line.material as THREE_NS.LineBasicMaterial).opacity = on * range(p, 0.28, 0.6);
      flash = Math.max(flash, on * range(p, 0.28, 0.6));
    }
    flashLight.intensity = flash * 40;
    scene.fog = p < 0.34 ? new T.FogExp2(0x040a07, 0.06) : new T.FogExp2(0x03060d, 0.05);

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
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
    if (!raf) frame();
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
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
