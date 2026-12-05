# Lightning that does not look drawn

Thin straight sparks look like a drawing. Real lightning has these traits; `assets/film-kit/lightning.ts` renders all of them.

1. **Fractal channel.** Midpoint displacement: split each segment, push the midpoint sideways, halve the push, repeat 5 to 7 times. Jagged at every scale.
2. **Forks that thin out.** Branches leave the main channel at 20 to 45 degrees, are about half as wide, and fork once more. Few forks, not a bush.
3. **Taper.** The channel is widest at the source and thins by about a third along its length.
4. **Core and bloom.** Four additive passes: wide faint blue halo, narrower halo, pale mid, white core. The core is 1 to 3 px; the halo does the rest.
5. **Flicker, not re-roll.** One strike keeps its channel and pulses through return strokes: bright, dip to 30 percent, second strike, decay (about 420 ms). Only start a new channel for a new strike.
6. **The world reacts.** Planes lift about 10 percent, fog glows, a faint cool wash. Without that the bolt floats on top of the scene.
7. **Arcs from a body** (eyes, hands): short, 1 or 2 per source, re-rolled about 7 times a second with a flicker in between, never constant.

## Safety (not optional)

- No more than 3 flashes in any second; the kit's strikes are about 1.8 s apart at full strength with two return strokes (about 1.1 flashes per second).
- No large, bright full-screen flash. Keep the wash at 0.1 or less (`film-check` fails above it).
- Reduced motion turns lightning off. Offer a way to pause motion on long pages.

## Tuning

Halve it first, then add back. Most pages want one strike every 2 to 4 seconds, not a storm. Strength is 0 to 1 per scene (`lightning.sky`, `lightning.eyes`).
