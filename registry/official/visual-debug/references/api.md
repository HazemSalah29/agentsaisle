# Tweakpane API by version

Names differ between majors. Read the installed version from `package.json` first. Check the official docs
(tweakpane.github.io/docs) before relying on a detail; `TODO(verify)` marks what was not checked against the
current release.

| Task                    | v4                                                                                                                                           | v3                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Import                  | `import { Pane } from "tweakpane"`                                                                                                           | `import { Pane } from "tweakpane"`               |
| Number or color control | `pane.addBinding(obj, "key", { min, max, step })`                                                                                            | `pane.addInput(obj, "key", { min, max, step })`  |
| Read-only monitor       | `pane.addBinding(obj, "key", { readonly: true })`; add `view: "graph"` with `min`/`max` for a graph                                          | `pane.addMonitor(obj, "key", { view: "graph" })` |
| Group                   | `pane.addFolder({ title })`                                                                                                                  | `pane.addFolder({ title })`                      |
| Button                  | `pane.addButton({ title })` then `.on("click", fn)`                                                                                          | same                                             |
| Save the values         | `pane.exportState()` / `pane.importState(s)`                                                                                                 | `pane.exportPreset()` / `pane.importPreset(p)`   |
| Frame-rate graph        | Essentials plugin: `pane.registerPlugin(EssentialsPlugin)` then `pane.addBlade({ view: "fpsgraph" })` and `begin()`/`end()` around the frame | same idea, plugin version 0.x (TODO(verify))     |

## Notes

- Bindings read and write the object you pass, so keep one `params` object and read from it every frame.
- A plain monitor does not poll by itself on a custom schedule: call `pane.refresh()` if the value changes outside the loop.
- Plugins are separate packages (`@tweakpane/plugin-essentials`); each needs its own devDependency, so ask first.
- Use `pane.dispose()` when a component unmounts (React, Vue, Svelte) so panels do not pile up.
