---
name: design-motion-ui
description: Give a web interface consistent, purposeful motion. Pick a motion personality, generate duration and easing tokens, choreograph entrances, feedback and dialogs, and check the code for slow, linear, layout-shifting or reduced-motion-blind animation. Use when the user asks to animate a UI, add transitions or micro-interactions, fix janky or slow motion, or make motion feel consistent. Do not use for video, Lottie files or full-page scroll storytelling.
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
- They want scroll-driven page storytelling or a portfolio site kit (use `design-motion-portfolio`).
- The change is static layout or colour.

## Steps
1. Find the stack and existing motion: grep for `transition`, `animation`, `@keyframes`, `framer-motion`, `gsap`. Note where tokens already live.
2. Pick one personality from `references/personality.md` (`calm` is the default for product UI). Ask only if the brand is unclear. One personality per project.
3. Generate tokens: `node <skill>/scripts/motion-tokens.mjs --personality calm --format css` (or `tailwind`, `json`). Show the output; add `--write <file>` to save it (it will not overwrite without `--force`).
4. Apply the pattern for each change from `references/patterns.md`: entrance, exit, hover and press, toast, dialog, list, loading. Use the tokens, never raw numbers. Animate `transform` and `opacity` only.
5. Choreograph groups with `references/choreography.md`: lead with the main element, stagger by `--motion-stagger`, keep the total under `--motion-stagger-max`.
6. Add reduced motion: the generated CSS already shortens durations under `prefers-reduced-motion`; in JS use `useReducedMotion` or `matchMedia`. Keep state changes visible without movement.
7. Check: `node <skill>/scripts/motion-lint.mjs <src folder>`. Fix every finding or say why it stays. Use `references/troubleshooting.md` for jank.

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
- Every new animation uses tokens, only transform and opacity, and has a reduced-motion path.
- Entrances use ease-out, exits use ease-in and are shorter than entrances.
