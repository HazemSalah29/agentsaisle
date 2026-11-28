# Reel

A motion-graphics Instagram reel (or carousel) for the user's own page, made from a checked source. It has its own studio folder, notes and steps, so it does not use `video-core`'s Remotion engine, and it is installed as separate skills so the user only gets the looks they use.

## When

The user says reel, "animated lesson", carousel, "made-up story that teaches X", or types `/video reel`. If they want a short explainer, kinetic-type or app demo, use those formats instead.

## How

1. Pick the look family from the request, or ask which look in one line. Families (each a sibling skill folder; read its `SKILL.md`):
   - `animate-sketch`: hand-drawn and inked (chalk, pencil, watercolour, brush ink, napkin).
   - `animate-paper`: paper, print and collage (cut-outs, riso, linocut, origami, posters).
   - `animate-ornament`: calligraphy, geometric and gilded (manuscript, stained glass, tile, gold).
   - `animate-world`: 3D and isometric scenes (islands, voxels, low-poly, wireframe).
   - `animate-atmosphere`: light, mood and abstract motion graphics (night, lantern, rain, flow fields, retro screens).
   - `animate-story`: characters in a lit world, and made-up stories (parables).
2. If that family's folder is not installed, do not improvise: say which one fits and give the line `aisle add animate-<family>`; if several are installed and the user has no preference, offer the nearest two.
3. Read `<animate-family>/SKILL.md` and follow it. It hands over to the shared reel kit `animate-reel`, which runs its own checks (`scripts/studio.mjs doctor`), keeps its own studio folder (`00 - notes`, `03 - export`) and ends at the MP4 and caption. Do not run `pipeline.mjs` or `doctor.mjs` for a reel.
4. Subcommands the user may type: `/video reel start`, `ideas`, `today`, `save`, `review`, `carousel`, `bulk <ids>`.

## Needs from the user

The source (a link, a book page, a hadith or ayah on an Islamic page), their page's name and voice (asked once), and a yes at each of the five stops. Sounds come from the installed packs; nothing is downloaded and nothing is uploaded.
