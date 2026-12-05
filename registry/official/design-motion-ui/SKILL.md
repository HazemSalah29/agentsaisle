---
name: design-motion-ui
description: Give a web interface consistent, purposeful motion. Pick a motion personality, generate duration and easing tokens, choreograph entrances, feedback and dialogs, and check the code for slow, linear, layout-shifting or reduced-motion-blind animation. Use when the user asks to animate a UI, add transitions or micro-interactions, fix janky or slow motion, or make motion feel consistent. It also builds cinematic scroll-driven pages (a layered 3D film with cut-out characters, fog and realistic lightning). Do not use for video files, Lottie files or a full portfolio site kit.
disable-model-invocation: true
model: sonnet
effort: medium
allowed-tools: Read Write Edit Glob Grep Bash(node *)
---

# UI motion

Motion explains change: what appeared, what moved, what responded. This skill chooses one personality, turns it into tokens, applies them with a fixed set of patterns, and checks the result as text. It works with plain CSS, Tailwind, Framer Motion or GSAP; the numbers are the same.

## Use when
- The user wants transitions, micro-interactions, loading states, dialogs or list entrances added or fixed.
- Motion feels slow, jumpy, inconsistent, or ignores reduced-motion settings.

## Don't use when
- They want a rendered video or a Lottie file (use the video skills).
- They want a ready-made portfolio site kit (use `design-motion-portfolio`).
- The change is static layout or colour.

## Steps
1. Find the stack and existing motion: grep for `transition`, `animation`, `@keyframes`, `framer-motion`, `gsap`. Note where tokens already live.
2. Pick one personality from `references/personality.md` (`calm` is the default for product UI). Ask only if the brand is unclear. One personality per project.
3. Generate tokens: `node <skill>/scripts/motion-tokens.mjs --personality calm --format css` (or `tailwind`, `json`). Show the output; add `--write <file>` to save it (it will not overwrite without `--force`).
4. Apply the pattern for each change from `references/patterns.md`: entrance, exit, hover and press, toast, dialog, list, loading. Use the tokens, never raw numbers. Animate `transform` and `opacity` only.
5. Choreograph groups with `references/choreography.md`: lead with the main element, stagger by `--motion-stagger`, keep the total under `--motion-stagger-max`.
6. Add reduced motion: the generated CSS already shortens durations under `prefers-reduced-motion`; in JS use `useReducedMotion` or `matchMedia`. Keep state changes visible without movement.
7. Check: `node <skill>/scripts/motion-lint.mjs <src folder>`. Fix every finding or say why it stays. Use `references/troubleshooting.md` for jank.

## Film mode (cinematic scroll page)
Use when the user wants a movie-style or launch page where scrolling changes scenes. This is what `apps/web` `/examples/storm-and-iron` is built from. Read `references/film.md` first.
1. Rights: ask where every image comes from. Never fetch or recreate characters, logos or likenesses from the web. Licensed files are supplied by the user, kept out of git, and named in `rightsNote`. See `references/film-assets.md`.
2. Write the beats (2 or 3 scenes, one change each) and the scroll ranges. Cross-fade neighbours over the same window.
3. Cut-outs: `node <skill>/scripts/subject-mask.mjs photo.jpg mask.png` (macOS), then `prep-assets.mjs --photo photo.jpg --mask mask.png --name hero --out public/film --fade 30,12,90`. For a part that floats in front (an emblem), add `--float-mask part-mask.png --float-name part --fill "#3cdc64"`: it lifts the part and fills the hole.
4. Install the kit: `node <skill>/scripts/install-film-kit.mjs --write`. Add `three` yourself. Copy `assets/film-example.config.json` and edit it (ranges, eyes, float box from step 3, camera moves, lightning strengths).
5. Render `<ScrollFilm config alts base captions hint>` with the title card as children. Keep licensed photos in a git-ignored folder behind an environment switch, with original art or a plain fallback when it is off.
6. Lightning: `references/lightning.md`; start at half strength. Check: `node <skill>/scripts/film-check.mjs film.config.json --public ./public`, then `motion-lint.mjs`. Look at stills of every scene.

## Budget
- Search first (grep, glob, symbol search). Read line ranges, not whole files.
- Read at most 8 files per step. If you need more, write down what you learned and narrow the question.
- Do not re-read a file you just wrote or edited.
- Prefer the smallest command output that answers the question: head, tail, quiet flags, filtered lists.
- Read a reference file only for the step that needs it.

## Output
- Personality chosen and why, the token file path, the list of components changed, and the lint result. Say what you did not animate on purpose.

## Done when
- `motion-lint` reports clean, or each remaining finding is explained.
- In film mode: `film-check` is clean, every image has a declared right, flashes stay under 3 per second, and reduced motion shows the story without lightning or drift.
- Every new animation uses tokens, only transform and opacity, and has a reduced-motion path.
- Entrances use ease-out, exits use ease-in and are shorter than entrances.
