"use client";

import {
  cubicBezier,
  m,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { LICENSED_ART } from "./art";
import { createPhotoScene } from "./photo-scene";
import { createPhotoScene3D } from "./photo3d";
import { createScene, type SceneHandle } from "./scene3d";
import { PERSONALITIES } from "../../../lib/motion-demo";
import { Hammer, Tyrant, Warden } from "./art";

/** Names and copy live here so licensed or final text can replace them in one place. */
const FILM = {
  title: "DOOMSDAY",
  tagline: "Two powers. One last storm.",
  scenes: [
    "Scene 01 · The Iron Sovereign",
    "Scene 02 · The Storm Bearer",
    "Scene 03 · The Reckoning",
  ],
};

// Motion tokens: the premium personality from design-motion-ui (long, smooth, cinematic).
const T = PERSONALITIES.premium;
const enter = cubicBezier(...T.enter);

const BOLTS = [
  { d: "M120 0 L96 150 L132 150 L84 340 L120 340 L60 560", delay: 0.2, left: "12%" },
  { d: "M120 0 L140 120 L108 120 L150 300 L116 300 L170 520", delay: 1.6, left: "70%" },
  { d: "M120 0 L100 100 L128 100 L90 260 L118 260 L80 440", delay: 3.1, left: "42%" },
];

function Fog({ tint, reduced }: { tint: string; reduced: boolean }) {
  const blobs = [
    { x: ["-10%", "8%", "-10%"], y: ["0%", "-6%", "0%"], d: 22, size: "90vmax", pos: "-20% 30%" },
    { x: ["6%", "-8%", "6%"], y: ["-4%", "5%", "-4%"], d: 30, size: "80vmax", pos: "40% 50%" },
    { x: ["-4%", "10%", "-4%"], y: ["6%", "-3%", "6%"], d: 26, size: "70vmax", pos: "10% 70%" },
  ];
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden>
      {blobs.map((b, i) => (
        <m.div
          key={i}
          className="absolute rounded-full"
          style={{
            width: b.size,
            height: b.size,
            left: b.pos.split(" ")[0],
            top: b.pos.split(" ")[1],
            background: `radial-gradient(closest-side, ${tint}, transparent 70%)`,
            opacity: 0.95,
          }}
          animate={reduced ? undefined : { x: b.x, y: b.y }}
          transition={{ duration: b.d, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}

function Lightning({ intensity, reduced }: { intensity: MotionValue<number>; reduced: boolean }) {
  return (
    <m.div
      className="pointer-events-none absolute inset-0"
      style={{ opacity: intensity }}
      aria-hidden
    >
      {BOLTS.map((b, i) => (
        <m.svg
          key={i}
          viewBox="0 0 240 560"
          className="absolute top-0 h-[85vh]"
          style={{ left: b.left, filter: "drop-shadow(0 0 10px #9fd4ff)" }}
          initial={{ opacity: reduced ? 0.25 : 0 }}
          // At most one flash every 4.5 s per bolt and three bolts staggered: well under 3 flashes per second.
          animate={reduced ? undefined : { opacity: [0, 1, 0.2, 0.9, 0] }}
          transition={{
            duration: 0.45,
            times: [0, 0.1, 0.3, 0.5, 1],
            delay: b.delay,
            repeat: Infinity,
            repeatDelay: 4,
            ease: "linear",
          }}
        >
          <path d={b.d} fill="none" stroke="#e8f4ff" strokeWidth="5" strokeLinejoin="round" />
        </m.svg>
      ))}
    </m.div>
  );
}

export function StormAndIron() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = Boolean(useReducedMotion());
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });

  // Mouse tilt on the first figure: a little depth, transform only.
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-1, 1], [6, -6]), { stiffness: 120, damping: 18 });
  const ry = useSpring(useTransform(mx, [-1, 1], [-8, 8]), { stiffness: 120, damping: 18 });
  useEffect(() => {
    if (reduced) return;
    const on = (e: PointerEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = (e.clientY / window.innerHeight) * 2 - 1;
      mx.set(x);
      my.set(y);
      glRef.current?.setPointer(x, y);
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, [mx, my, reduced]);

  // The 3D set (three.js, loaded on demand). If WebGL is unavailable the SVG figures below are shown instead.
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<SceneHandle | null>(null);
  const [gl, setGl] = useState<"pending" | "ok" | "fail">("pending");
  useEffect(() => {
    let dead = false;
    (async () => {
      const canvas = canvasRef.current as HTMLCanvasElement;
      // The photo film is tried first (it checks its assets before touching the canvas); then the 3D set.
      const photo = LICENSED_ART.photos
        ? ((await createPhotoScene3D({ canvas, reduced, base: LICENSED_ART.photos })) ??
          (await createPhotoScene({ canvas, reduced, base: LICENSED_ART.photos })))
        : null;
      return photo ?? createScene({ canvas, reduced });
    })()
      .then((h) => {
        if (dead) return h?.dispose();
        if (!h) return setGl("fail");
        glRef.current = h;
        h.setProgress(p.get());
        setGl("ok");
      })
      .catch(() => !dead && setGl("fail"));
    return () => {
      dead = true;
      glRef.current?.dispose();
      glRef.current = null;
    };
  }, [reduced, p]);
  useMotionValueEvent(p, "change", (v) => glRef.current?.setProgress(v));

  // Scene A: the tyrant pushes in and fades out (a film "push and dissolve").
  const aOpacity = useTransform(p, [0, 0.26, 0.38], [1, 1, 0]);
  const aScale = useTransform(p, [0, 0.38], [1, 1.2], { ease: enter });
  const aY = useTransform(p, [0, 0.38], ["0vh", "-4vh"]);
  // Scene B: the warden rises in, recalls the hammer, then holds.
  const bOpacity = useTransform(p, [0.3, 0.44, 0.8, 0.9], [0, 1, 1, 0]);
  const bY = useTransform(p, [0.3, 0.46], ["6vh", "0vh"], { ease: enter });
  const hx = useTransform(p, [0.5, 0.68], reduced ? ["0vw", "0vw"] : ["62vw", "0vw"], {
    ease: enter,
  });
  const hy = useTransform(p, [0.5, 0.68], reduced ? ["0vh", "0vh"] : ["-70vh", "0vh"], {
    ease: enter,
  });
  const hr = useTransform(p, [0.5, 0.68], reduced ? [-12, -12] : [620, -12], { ease: enter });
  const eyes = useTransform(p, [0.4, 0.68], [0.1, 1]);
  const flash = useTransform(p, [0.66, 0.685, 0.76], [0, reduced ? 0 : 0.55, 0]);
  const ring = useTransform(p, [0.67, 0.82], [0.2, 3.2]);
  const ringO = useTransform(p, [0.67, 0.7, 0.82], [0, 0.8, 0]);
  const bolts = useTransform(p, [0.3, 0.62, 0.9], [0.15, 1, 0.5]);
  // Backgrounds and the end card.
  const greenBg = useTransform(p, [0.2, 0.42], [1, 0]);
  const blueBg = useTransform(p, [0.2, 0.42], [0, 1]);
  const cOpacity = useTransform(p, [0.84, 0.94], [0, 1]);
  const cY = useTransform(p, [0.84, 0.94], ["3vh", "0vh"], { ease: enter });
  const cap1 = useTransform(p, [0, 0.04, 0.26, 0.32], [0, 1, 1, 0]);
  const cap2 = useTransform(p, [0.4, 0.46, 0.76, 0.82], [0, 1, 1, 0]);
  const cap3 = useTransform(p, [0.86, 0.92, 1], [0, 1, 1]);
  const progress = useTransform(p, [0, 1], [0, 1]);
  const hint = useTransform(p, [0, 0.06], [1, 0]);

  return (
    <div className="ml-[calc(50%-50vw)] w-screen bg-black text-white">
      <style>{`body{overflow-x:clip}`}</style>
      <div ref={ref} className="relative h-[520vh]">
        <div className="sticky top-0 h-screen overflow-hidden">
          {/* backgrounds */}
          <m.div
            className="absolute inset-0"
            style={{
              opacity: greenBg,
              background: "radial-gradient(ellipse at 50% 60%, #12331f 0%, #040a07 70%)",
            }}
          />
          <m.div
            className="absolute inset-0"
            style={{
              opacity: blueBg,
              background: "radial-gradient(ellipse at 60% 40%, #10264a 0%, #03060d 70%)",
            }}
          />
          <m.div className="absolute inset-0" style={{ opacity: greenBg }}>
            <Fog tint="rgba(80,220,120,0.55)" reduced={reduced} />
          </m.div>
          <m.div className="absolute inset-0" style={{ opacity: blueBg }}>
            <Fog tint="rgba(100,150,255,0.45)" reduced={reduced} />
          </m.div>
          {gl === "fail" && <Lightning intensity={bolts} reduced={reduced} />}
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="An armoured sovereign in a green hood, then a storm warrior recalling his hammer under lightning"
            className="absolute inset-0 h-full w-full"
          />

          {/* 2D fallback figures, only when WebGL is unavailable */}
          {gl === "fail" && (
            <>
              {/* scene A */}
              <m.div
                className="absolute inset-0 grid place-items-center"
                style={{ opacity: aOpacity, y: aY, scale: aScale }}
              >
                <div
                  className="h-[78vh] [perspective:900px]"
                  style={{ filter: "drop-shadow(0 0 60px rgba(80,220,120,.35))" }}
                >
                  <m.div
                    className="h-full"
                    style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
                  >
                    <m.div
                      className="h-full"
                      initial={{ opacity: 0, y: T.travel * 2 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: T.dur.hero / 1000, ease: enter }}
                    >
                      <Tyrant label="An armoured sovereign in a green hood, eyes glowing" />
                    </m.div>
                  </m.div>
                </div>
              </m.div>

              {/* scene B */}
              <m.div
                className="absolute inset-0 grid place-items-center"
                style={{ opacity: bOpacity, y: bY }}
              >
                <div
                  className="relative h-[78vh] aspect-[400/560]"
                  style={{ filter: "drop-shadow(0 0 60px rgba(120,170,255,.4))" }}
                >
                  <Warden
                    label="A storm warrior raising a hand, lightning in his eyes"
                    eyeGlow={
                      <m.g style={{ opacity: eyes }}>
                        <circle cx="187" cy="150" r="9" fill="#9fd4ff" opacity="0.55" />
                        <circle cx="213" cy="150" r="9" fill="#9fd4ff" opacity="0.55" />
                        <circle cx="187" cy="150" r="3.5" fill="#fff" />
                        <circle cx="213" cy="150" r="3.5" fill="#fff" />
                      </m.g>
                    }
                  />
                  <m.div
                    className="absolute w-[22%]"
                    style={{ left: "75%", top: "-1%", x: hx, y: hy, rotate: hr }}
                  >
                    <Hammer label="A heavy war hammer" />
                  </m.div>
                  <m.div
                    className="absolute h-40 w-40 rounded-full border-2 border-[#9fd4ff]"
                    style={{ left: "75%", top: "4%", scale: ring, opacity: ringO }}
                    aria-hidden
                  />
                </div>
              </m.div>
            </>
          )}

          {/* impact flash (disabled under reduced motion) */}
          <m.div
            className="pointer-events-none absolute inset-0 bg-white"
            style={{ opacity: flash }}
            aria-hidden
          />

          {/* scene C */}
          <m.div
            className="absolute inset-0 grid place-items-center px-6 text-center"
            style={{ opacity: cOpacity, y: cY }}
          >
            <div>
              <h1
                className="font-[family-name:var(--f-display)] text-[clamp(3rem,13vw,10rem)] leading-none tracking-tight"
                style={{ color: "#fff", textShadow: "0 0 40px rgba(159,212,255,.45)" }}
              >
                {FILM.title}
              </h1>
              <p
                style={{ color: "rgba(255,255,255,.85)" }}
                className="mt-4 font-[family-name:var(--f-serif)] text-2xl italic sm:text-4xl"
              >
                {FILM.tagline}
              </p>
              <div className="mt-8 flex justify-center">
                <span className="hud-label text-white/60">Coming soon</span>
              </div>
            </div>
          </m.div>

          {/* captions, progress rail, scroll hint */}
          <div className="pointer-events-none absolute bottom-8 left-6 right-6 sm:left-10">
            {FILM.scenes.map((s, i) => (
              <m.p
                key={s}
                className="hud-label absolute bottom-0 text-white/70"
                style={{ opacity: [cap1, cap2, cap3][i] }}
              >
                {s}
              </m.p>
            ))}
          </div>
          <m.p
            className="hud-label absolute bottom-8 right-6 text-white/60 sm:right-10"
            style={{ opacity: hint }}
          >
            Scroll
          </m.p>
          <div
            className="absolute right-3 top-1/2 h-40 w-px -translate-y-1/2 bg-white/20 sm:right-6"
            aria-hidden
          >
            <m.div className="h-full origin-top bg-white" style={{ scaleY: progress }} />
          </div>
        </div>
      </div>
    </div>
  );
}
