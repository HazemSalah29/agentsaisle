# Reading a clip into a spec

`motion.mjs` measures; you read. For each row of `spec.md`:

- **What it is**: open the filmstrip and name the thing (a title rising, a card flipping, a number counting). Name it by role, not by its look.
- **Scene kind**: pick from `<video-core>/references/scene-kinds.md` the kind that carries that role (`title`, `list`, `number`, `versus`, `steps`, `chart`, `nodes`, `kinetic`, `screen`, `quote`, `broll`). Several rows can share one scene.
- **Start and length**: keep the measured numbers. They are at the analysis rate (30 fps by default, so one frame is about 33 ms).
- **Easing**: the estimate comes from where the change is concentrated inside the segment: `ease-out` has its peak early, `ease-in` late, `linear` is flat. Check it against the filmstrip: look at the middle frames, not only the first and last.
- **Cuts**: a one-frame jump. Copy the cut at the same time; a cross-fade where the reference cuts is a failed row.
- **Holds**: a stretch where nothing moves is part of the rhythm. Keep it; do not fill it.

Things measured from pixels cannot tell a slow zoom from a slow slide, or two things moving together from one. Where the table is unclear, crop (`--crop`) around the thing and measure again.

For `pixel` fidelity also record fonts, sizes, colours and spacing from the frames. The video skills ship their own look, so some of that may not be reachable: say which parts and why.
