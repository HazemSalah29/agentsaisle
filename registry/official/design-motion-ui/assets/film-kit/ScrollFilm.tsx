"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFilm, sceneOpacity, type FilmConfig, type FilmHandle } from "./film-engine";

/**
 * A scroll-driven film: a tall section with a sticky stage. As the visitor scrolls, the scenes in `config` cross-fade
 * in a layered 3D set. Without WebGL it falls back to plain cross-fading images. Reduced motion shows the same story
 * with no drift, no bobbing and no lightning. Put the title card or call to action in `children` (it fades in over
 * `endRange`). Captions come from `captions` (one per scene).
 */
const GRADIENT = {
  blue: "radial-gradient(ellipse at 60% 40%, #10264a 0%, #03060d 70%)",
  green: "radial-gradient(ellipse at 50% 60%, #12331f 0%, #040a07 70%)",
};

export function ScrollFilm({
  config,
  base,
  alts,
  captions = [],
  endRange = [0.84, 0.94],
  height = "520vh",
  children,
}: {
  config: FilmConfig;
  /** Folder (under public/) that holds the images. */
  base: string;
  /** One alt text per scene, read by screen readers. */
  alts: string[];
  captions?: string[];
  endRange?: [number, number];
  height?: string;
  children?: ReactNode;
}) {
  const section = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<FilmHandle | null>(null);
  const [progress, setProgress] = useState(0);
  const [gl, setGl] = useState<"pending" | "ok" | "fail">("pending");
  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    let dead = false;
    createFilm({ canvas: canvas.current as HTMLCanvasElement, reduced, base, config })
      .then((h) => {
        if (dead) return h?.dispose();
        if (!h) return setGl("fail");
        handle.current = h;
        setGl("ok");
      })
      .catch(() => !dead && setGl("fail"));
    return () => {
      dead = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [base, config, reduced]);

  useEffect(() => {
    const onScroll = () => {
      const el = section.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      setProgress(p);
      handle.current?.setProgress(p);
    };
    const onPointer = (e: PointerEvent) => {
      if (reduced) return;
      handle.current?.setPointer(
        (e.clientX / window.innerWidth) * 2 - 1,
        (e.clientY / window.innerHeight) * 2 - 1,
      );
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [reduced, gl]);

  const end = Math.min(1, Math.max(0, (progress - endRange[0]) / (endRange[1] - endRange[0])));

  return (
    <div ref={section} style={{ height, position: "relative", background: "#000", color: "#fff" }}>
      <div style={{ position: "sticky", top: 0, height: "100vh", overflow: "hidden" }}>
        {config.scenes.map((s, i) => (
          <div
            key={s.id}
            style={{
              position: "absolute",
              inset: 0,
              opacity: sceneOpacity(s.range, progress),
              background: GRADIENT[s.palette],
            }}
          >
            {gl === "fail" && (
              <img
                src={`${base}/${s.image}`}
                alt={alts[i] ?? ""}
                style={{
                  position: "absolute",
                  left: "50%",
                  top: 0,
                  height: "100%",
                  transform: "translateX(-50%)",
                  objectFit: "contain",
                }}
              />
            )}
          </div>
        ))}
        <canvas
          ref={canvas}
          role="img"
          aria-label={alts.join(". ")}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        />
        {children && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              opacity: end,
              transform: `translateY(${(1 - end) * 3}vh)`,
              pointerEvents: end > 0.5 ? "auto" : "none",
            }}
          >
            {children}
          </div>
        )}
        {captions.map((c, i) => {
          const s = config.scenes[i];
          const o = s ? sceneOpacity(s.range, progress) : 0;
          return (
            <p
              key={c}
              style={{
                position: "absolute",
                left: 24,
                bottom: 28,
                margin: 0,
                opacity: o,
                fontSize: 12,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
              }}
            >
              {c}
            </p>
          );
        })}
        <div
          aria-hidden
          style={{
            position: "absolute",
            right: 12,
            top: "50%",
            height: 160,
            width: 1,
            background: "rgba(255,255,255,.2)",
            transform: "translateY(-50%)",
          }}
        >
          <div
            style={{
              height: "100%",
              background: "#fff",
              transformOrigin: "top",
              transform: `scaleY(${progress})`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
