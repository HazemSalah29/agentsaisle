# Plan: split `video` into style skills

Status: proposal, nothing built. Written 2026-11-28 from a read of `registry/official/video*` and `animate-reel*` (no renders run).

## Problem

`video` 0.30.0 is a 54-line router that `requires` 22 skills. `aisle add video` installs all of them: about 100 MB of skills plus about 85 MB of reel sound packs, even for someone who only wants a code explainer. It also hides two different products behind one name:

- **Remotion engine** (`video-core`): explainer, kinetic, showcase. Each has one fixed, tested look.
- **Reel studio** (`animate-reel`, own HTML/WebGL engine): 64 style recipes (`assets/styles/*.html` plus `references/style-*.md`), picked per reel.

Goal: each new skill produces a complete video in one style family, by itself, and installs only what it needs.

## Target skills

| #            | Skill (working name) | Engine   | Output                     | Look                                                                                           |
| ------------ | -------------------- | -------- | -------------------------- | ---------------------------------------------------------------------------------------------- |
| 1            | `video-explainer`    | Remotion | 30-45 s vertical explainer | code, request flows, sequences, rate-limit simulations, charts; presets `volt/ember/ice/grape` |
| 2            | `video-kinetic`      | Remotion | kinetic-type short         | words pop on the voice, slab cuts                                                              |
| 3            | `video-showcase`     | Remotion | app demo                   | recorded app, cursor, device frame, callouts                                                   |
| 4            | `animate-sketch`     | Reel     | 1080x1920 MP4              | hand-drawn and ink                                                                             |
| 5            | `animate-paper`      | Reel     | 1080x1920 MP4              | paper, print, collage                                                                          |
| 6            | `animate-ornament`   | Reel     | 1080x1920 MP4              | calligraphy, sacred geometry, gilded                                                           |
| 7            | `animate-world`      | Reel     | 1080x1920 MP4              | real 3D scenes (three.js)                                                                      |
| 8            | `animate-atmosphere` | Reel     | 1080x1920 MP4              | light, abstract, motion graphics, retro UI                                                     |
| 9 (optional) | `animate-story`      | Reel     | 1080x1920 MP4              | characters and parables (any look)                                                             |

`video` stays as the `/video` front door. It only routes (choose.md gets 8 or 9 rows instead of 4) and `requires` the family skills.

Names must follow `<niche>-<task>`; the reel kit already uses niche `animate`, hence `animate-*` and not `reel-*`. Confirm names before building.

Carousel (`animate-reel-carousel`) is stills, not a look. It stays a shared mode available from any reel skill.

## Recipe assignment (64 recipes; counts approximate)

- **animate-sketch (~15):** hand-drawn, lamp-ink, qalam-sketch, watercolour-bloom, watercolour-sketchbook, pressed-flower-journal, graphite-sketchbook, chalkboard-lesson, napkin-sketch, sumi-e-wash, line-art-story, one-line, cyanotype, botanical-plate, ink-in-water.
- **animate-paper (~11):** paper-diorama, riso-print, newsprint-collage, essay-collage, linocut, origami, papercraft-kit, matisse-cutouts, editorial-spread, swiss-grid-poster, chapter-cards.
- **animate-ornament (~11):** pen-stroke-calligraphy, word-stack, manuscript-page, stained-glass, zellige-tile, gold-vine, nouveau-card, art-deco-foil, compass-bloom, lattice-light, moon-phases.
- **animate-world (~12):** ember-room, ink-3d-world, iso-night, impasto, low-poly (+birds), voxel-diorama, isometric-pastel, growing-island, wireframe-terrain, frosted-glass, time-road.
- **animate-atmosphere (~15):** minimal-geometry, cinematic, pastel-cinema, dreamy-aura, lantern-night, rain-and-light, deep-sea-glow, flow-field, ridgeline, star-chart, flat-vector, blueprint, dot-ledger, pixel-quest, retro-os.
- **animate-story:** rim-light-stick plus the parable skill and the rider/stick-rig assets.

Fewer skills if wanted: merge paper + ornament (22 recipes), or world + atmosphere (27).

## Shared layer (dependencies, not user-facing)

- Remotion side (skills 1-3): `video-core`, `video-voice`, `video-write`, `video-brand`, `video-qa`, `video-publish`.
- Reel side (skills 4-9): the five chain steps (`animate-reel-topic|story|style|storyboard|build`), `references/chain.md`, `rules.md`, `sound.md`, the shared assets (`camera.js`, `motion.js`, `screens/`, `studio/`, `starter.html`, vendor), and the sound packs.
- Sound packs (`animate-reel-sounds`, `animate-reel-sfx-1..4`, about 85 MB) become a `requires` of the reel skills only. The three Remotion skills must not pull them in.
- The entry skill `animate-reel` is kept as the shared reel orchestrator (doctor, studio init, question round, the five stops). Each family skill is a thin entry that sets which recipes the style step may offer, then hands over to the chain.

## Engine sharing (checked in the repo)

Engines are mostly tied to one recipe, which makes the split easier than feared:

- `ember/` is used only by ember-room.
- `impasto/` is used only by impasto.
- `ink/` is used by lamp-ink (and `style-hand-drawn.md` mentions it): both go in animate-sketch except ink-3d-world, which needs `ink/` and the rider, so check whether it ships in animate-world with its own copy of `ink/` or `requires` animate-sketch.
- `rider.js` / `stick-rig.js` are used by ink-3d-world and rim-light-stick: they live in animate-story, and animate-world `requires` it for ink-3d-world (or ink-3d-world moves to animate-story).

Decision needed: that last one is the only real cross-family link. Recommended: move `ink-3d-world` to animate-story with the rider, because it is a character world. Then animate-world has no cross-links.

## Work plan

Each step is one commit, with `pnpm skills:build`, `pnpm lint:skills`, registry build and tests passing before the next.

1. **Fix the docs.** CLAUDE.md still describes HyperFrames, `video-kids`, `video-localize` and a `video-reel` name. All of that is gone (Remotion rebuild 0.29.0, rename to `animate-reel`). Update it first so the plan starts from what exists.
2. **Promote the three Remotion formats** (`video-explainer`, `video-kinetic`, `video-showcase`): user-invocable with real descriptions and `skill.meta.yaml` (can_do, friendly, setup), moved out of `user-invocable: false`. `video-explainer` does not exist as a skill yet: the explainer chain lives in `video/references/explain.md` plus `video-write` and `video-explain`. Decide whether it is a rename of `video-explain` or a new entry skill.
3. **Slim `video`** to a router: update `choose.md`, drop the reel parts from its `requires`.
4. **Split the reel recipes** into family skills: move `references/style-*.md`, `prompt-*.md` and `assets/styles/*.html` per the table above; give each family a `style-index.md` of its own; change the style step so it reads the installed families only. Fix every cross-link (`style-index.md`, `chain.md`, `look.md`, `variants.md`) and add a test that every recipe has a home and every link resolves.
5. **Rewire sounds**: reel skills `requires` the packs; verify `mix.py` still finds them next to its own folder after the move.
6. **Registry**: add `animate` niche rows to `registry/aisles.yaml`; check the build's "every niche in exactly one aisle" rule; update profiles if any names changed.
7. **Install check**: `aisle add` for each new skill in an empty folder, confirm size and no unexpected dependency (explainer must not install sounds or recipes).
8. **Web**: the `/skills/video` page and the "friendly" copy list the families; check they still render.
9. **Tags**: new official skills need their tags (`<name>@<version>`) pushed before `stage` builds on Vercel.

## Risks

- The registry allows no nesting, so shared parts are `requires` only. Installing one family pulls the shared chain (about 10 MB) and the sound packs (about 85 MB) once.
- Moving recipes can silently break links between recipe pages; the test in step 4 is what catches it.
- Descriptions of nine skills with similar looks can compete in routing. Keep each description to its look and its trigger words, and keep `video` as the one router users type.
- No end-to-end render has been run in this review; every family should be rendered once (one recipe each) before shipping.
- Honesty rules still apply: no performance numbers on any new page, and the skills stay untested until an eval exists.

## Open questions for the owner

1. Names: `animate-*` as above, or something else?
2. Merge paper + ornament, or keep them apart?
3. Is `animate-story` wanted as a ninth skill, with ink-3d-world moving into it?
4. `video-explainer`: rename `video-explain`, or a new entry skill?

## Revision 2026-11-28: registry dependencies

Found while starting step 2: the registry's library model (`part_of` / `requires`) gives each shared part exactly one library, and the CLI installs a library as a whole. Independent style skills that share `video-core` or the sound packs were not expressible. Decision (owner): add real dependencies.

**Done (commit 5b542fc):** a skill may set `depends_on: [skill, ...]` in `skill.meta.yaml` (registry field `dependsOn`).

- A dependency is shared: any number of skills can name it. The build rejects unknown names, self-reference, a library part as target, a part that sets `depends_on`, and cycles (`dependencyProblems`).
- `aisle add` resolves dependencies and library parts all the way down, dependencies first, each named once.
- Before installing it compares every dependency and part the user did not name with `aisle-lock.json`: same version, same commit and the folder still present means it is left alone. It prints `To install: ...` and `Already installed, left alone: ...`, and downloads nothing for what is already there. A deleted folder or a new version counts as missing.
- It applies to every skill, not only video. Skills the user names on the command line keep the old behaviour (overwrite prompt).
- Not changed: `aisle remove` still removes only a library's parts, never a shared dependency (another skill may use it). `aisle update` does not yet walk dependencies (follow-up).
- System tools (ffmpeg, Chrome, Python packages) are not installed by the CLI; `doctor` checks them and lists only what is missing. That rule stays.

**Consequences for the plan**

- The Remotion skills' shared parts (`video-core`, `video-voice`, `video-write`, `video-brand`, `video-qa`, `video-publish`, `video-explain`) must stop being `part_of: video` and become standalone skills that the three format skills `depends_on`. `video` becomes a router that depends on the three formats.
- Standalone support skills would appear in the catalog and in `aisle list`. Needed first: an `internal: true` meta flag (hidden from the catalog, aisles, search and `list`, shown on the page of the skill that needs them).
- Reel side: `animate-reel` (entry) depends on the five step skills, the parable and carousel skills and the sound packs; each style family depends only on `animate-reel`. The sound packs therefore install once, only for reels, and a second family installs without them again.
- `/video reel` in the router must say which family to install when none is present.
- The explainer, kinetic and showcase formats do not use the sound packs: their sound effects and music bed are generated by `video-core`.

**Revised order:** (a) `internal` flag in schema, web and CLI; (b) detach the Remotion parts from the `video` library and add the three format skills (step 2); (c) slim `video` (step 3); (d) reel parts to `depends_on` and the family split (steps 4 and 5); then registry aisles, install check, web and tags as before. `aisle update` following dependencies is added with (a).

## Status 2026-11-28 (after the reel split)

**Done** (commits 5b542fc, 08d2e30, ef6b7ea, 36e700b on `stage`):

- `depends_on`, `internal`, dependency-aware install, update and list (see the revision above).
- The reel's 64 recipes live in six family skills: `animate-sketch` (14), `animate-paper` (11), `animate-ornament` (10), `animate-world` (9), `animate-atmosphere` (15), `animate-story` (4: rim-light-stick, lamp-ink, ink-3d-world, ember-room). `pen-stroke-calligraphy` stays in `animate-reel` because every Islamic-page reel uses it.
- Changes from the first draft of the plan: lamp-ink and ember-room moved into `animate-story`, so the character engines (`ink/`, `ember/`, `stick-rig.js`, `rider.js`) and the 4.8 MB three.js live only there; `impasto/` lives in `animate-world`. `motion.js`, `camera.js` and the Arabic font are byte-identical copies where needed (test-enforced).
- `animate-reel` (0.2.0) and its five steps, parable, carousel and sound packs are `internal`; every family depends on `animate-reel` only. `video` (0.31.0) no longer requires any reel skill; `/video reel` routes to the installed family or says which one to add.
- Real registry check: `aisle add animate-sketch` plans 14 installs; `animate-story` afterwards adds only itself; `aisle add video` plans 10 installs and no sounds. The catalog lists exactly `video` and the six families.
- `registry/skill-tests/animate-families.test.ts` guards the split (each recipe has one home and its working page, links resolve, shared copies identical, only story carries three.js, sizes under 20 MB, dependencies).

**Not done, decision needed:** promoting `video-explainer`, `video-kinetic` and `video-showcase` to standalone skills. The whole Remotion side is about 2 MB, so installing one format alone would save almost nothing, and it would need `video-core`, the studio scripts (`doctor`, `init`, `pipeline`) and `craft.md` moved out of the `video` router plus changes to several tests. Recommended: leave `/video` as the single Remotion entry for now.

**Before this builds on Vercel:** push the new tags (`animate-reel@0.2.0`, `animate-reel-style@0.1.1`, `animate-reel-carousel@0.1.1`, `video@0.31.0`, `animate-sketch|paper|ornament|world|atmosphere|story@0.1.0`). They exist locally only. No end-to-end reel was rendered for any family (no ffmpeg or Chrome automation here); each family should be rendered once before release.
