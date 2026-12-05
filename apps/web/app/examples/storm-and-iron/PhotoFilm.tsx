"use client";

import config from "./film.config.json";
import { ScrollFilm } from "./kit/ScrollFilm";
import type { FilmConfig } from "./kit/film-engine";

// The kit in ./kit was installed with the design-motion-ui skill's install-film-kit script, the cut-outs were made with
// its prep-assets script, and film.config.json is checked with its film-check script. The photos live in a
// git-ignored folder, so this component is only used when NEXT_PUBLIC_STORM_PHOTOS is set (see page.tsx).
const film = config as unknown as FilmConfig & { alts: string[] };

export function PhotoFilm() {
  return (
    <div style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
      <style>{`body{overflow-x:clip}`}</style>
      <ScrollFilm
        config={film}
        base="/examples/storm-and-iron/film"
        alts={film.alts}
        captions={[
          "Scene 01 · The Iron Sovereign",
          "Scene 02 · The Storm Bearer",
          "Scene 03 · The Reckoning",
        ]}
        hint="Scroll"
        height="520vh"
      >
        <div style={{ textAlign: "center", padding: "0 24px" }}>
          <h1
            style={{
              margin: 0,
              color: "#fff",
              fontFamily: "var(--f-display)",
              fontSize: "clamp(3rem, 13vw, 10rem)",
              lineHeight: 1,
              letterSpacing: "-0.02em",
              textShadow: "0 0 40px rgba(159,212,255,.45)",
            }}
          >
            DOOMSDAY
          </h1>
          <p
            style={{
              margin: "16px 0 0",
              color: "rgba(255,255,255,.85)",
              fontFamily: "var(--f-serif)",
              fontStyle: "italic",
              fontSize: "clamp(1.4rem, 3.6vw, 2.4rem)",
            }}
          >
            Two powers. One last storm.
          </p>
          <p
            style={{
              margin: "28px 0 0",
              color: "rgba(255,255,255,.6)",
              fontSize: 12,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
            }}
          >
            Coming soon
          </p>
        </div>
      </ScrollFilm>
    </div>
  );
}
