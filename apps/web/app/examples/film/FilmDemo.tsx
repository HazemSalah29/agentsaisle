"use client";

import config from "./film.config.json";
import { ScrollFilm } from "./kit/ScrollFilm";
import type { FilmConfig } from "./kit/film-engine";

// The kit in ./kit was installed with the skill's install-film-kit script; film.config.json is checked with film-check.
const film = config as unknown as FilmConfig & { alts: string[] };

export function FilmDemo() {
  return (
    <div style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
      <style>{`body{overflow-x:clip}`}</style>
      <ScrollFilm
        config={film}
        base="/examples/film"
        alts={film.alts}
        captions={["Scene 01 · The Sovereign", "Scene 02 · The Storm"]}
        height="460vh"
      >
        <div style={{ textAlign: "center", padding: "0 24px" }}>
          <h1
            style={{
              margin: 0,
              color: "#fff",
              fontFamily: "var(--f-display)",
              fontSize: "clamp(2.6rem, 11vw, 8rem)",
              lineHeight: 1,
              textShadow: "0 0 40px rgba(159,212,255,.45)",
            }}
          >
            THE LAST STORM
          </h1>
          <p
            style={{
              margin: "16px 0 0",
              color: "rgba(255,255,255,.85)",
              fontFamily: "var(--f-serif)",
              fontStyle: "italic",
              fontSize: "clamp(1.2rem, 3.4vw, 2.2rem)",
            }}
          >
            A scroll film, built with design-motion-ui.
          </p>
        </div>
      </ScrollFilm>
    </div>
  );
}
