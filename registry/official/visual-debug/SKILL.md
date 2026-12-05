---
name: visual-debug
description: Tune and debug visual code live with a Tweakpane panel. Finds the numbers that shape a canvas, WebGL, animation or game-loop scene, wires them to sliders, adds monitors and a copy-values button, and keeps the panel out of production. Use when the user wants to tweak, tune or inspect visual parameters in the browser. Do not use for server code or static layouts.
model: sonnet
effort: medium
allowed-tools: Read Write Edit Glob Grep Bash(node *) Bash(git *) Bash(npm *) Bash(pnpm *) Bash(npx *)
---

# Visual debug

## Use when
- Colors, speeds, sizes, counts or easing in a canvas, WebGL, Three.js, animation or game loop need tuning by eye.
- A value changes over time and the user wants to watch it (frame rate, position, state).

## Don't use when
- The code is server-side, a CLI, or a static layout with no moving parts.
- The user wants a settings screen for end users; the panel is a developer tool.

## Steps
1. Run `node <skill>/scripts/scan.mjs [project-dir]`. It reports the Tweakpane version (if any), the framework, the tunable constants it found and whether a dev-only guard exists. It reads text only.
2. If Tweakpane is not a dependency, ask before adding it as a devDependency. Never add it without a yes.
3. Pick the 5 to 12 numbers that change what the user sees. Put them in one `params` object; replace the loose constants with reads from `params`.
4. Create the panel in its own `debug-panel` module, loaded only in development (`import.meta.env.DEV`, `process.env.NODE_ENV !== "production"` or a `?debug` URL flag). Production bundles must not contain it.
5. Bind each value with a sensible `min`, `max` and `step`. Group related ones in folders. Add a read-only monitor for values that change on their own.
6. Add an "Export" button that logs `pane.exportState()` and copies the tuned `params` as JSON, so the user can paste the final numbers back into the code.
7. Check the API for the installed major version; see `references/api.md`. Do not mix the version 3 and version 4 names.
8. Build once and confirm the panel is absent from the production output.

## Budget
- Search first (grep, glob, symbol search). Read line ranges, not whole files.
- Read at most 8 files per step. If you need more, write down what you learned and narrow the question.
- Do not re-read a file you just wrote or edited.
- Prefer the smallest command output that answers the question: head, tail, quiet flags, filtered lists.
- Edit only the files that own the tuned values plus the new panel module.

## Output
- The panel module, the files changed, the list of exposed parameters with their ranges, and how to open it.

## Done when
- Every exposed slider changes the scene live without a reload.
- The panel is guarded and absent from a production build.
- The tuned values can be exported and pasted back into the code.
