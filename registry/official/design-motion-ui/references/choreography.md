# Choreography

- **Lead with the hero.** The element the user came for moves first; supporting elements follow.
- **Stagger by index, cap the total.** Delay = index x `--motion-stagger`. If items x stagger passes `--motion-stagger-max`, reduce the step or animate the first few and show the rest at once. Lists over 8 items: stagger the first 6.
- **One direction per group.** Items in a group enter from the same side, by `--motion-travel`.
- **Layers.** Primary (what the user acts on), secondary (supporting detail, 40 to 60 ms later), ambient (background, slow, low contrast, and always stoppable).
- **Do not move everything.** If more than a third of the visible elements move at once the eye has nowhere to land. Fade the rest.
- **Anticipation and settle.** A press scales to about 0.96 in `instant`, then returns in `fast`. A dialog fades the scrim first, then the panel.
- **Reduced motion.** Replace travel with a fade or nothing; keep order and timing short (1 ms), never remove the state change itself.
- **Loops.** Ambient loops need a pause control or stop after a few cycles; never loop over text.
