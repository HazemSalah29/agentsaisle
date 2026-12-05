# Cinematic scroll film

A page where scrolling is the timeline: each scene is a story beat, and the cut between beats is a scroll range.

## Story first

Write the beats before any code, one line each: who is on screen, what changes, what the visitor feels. Two or three scenes is enough. A beat needs one change only: a push-in, a reveal, a recall, a strike.

## Structure

- A tall section (about 150 to 200 vh per scene) holding a sticky 100 vh stage. Scroll position 0 to 1 over the section is the timeline.
- Scenes cross-fade: `range: [fadeInStart, fadeInEnd, fadeOutStart, fadeOutEnd]`. Cross-fade neighbours over the same window (the first scene's fade-out and the next scene's fade-in use the same two numbers) so they trade places evenly; offset windows leave both half-visible and the stage dips dark. `film-check` samples 200 points and fails on a gap.
- A title card or call to action fades in last, over the final 10 percent.

## Depth (what makes it feel 3D without a model)

- Cut the subject out as a transparent PNG and stand it in a perspective scene. Put parts at other depths: a floating emblem or prop 0.5 to 1 unit in front, fog behind and in front, dust everywhere.
- The camera dollies a little across the first scene and follows the pointer by a few percent. Different depths shift by different amounts: that is the parallax.
- Compensate scale for depth (`(cameraZ - z) / cameraZ`) so a floated part matches its source size at rest.

## Light and weather

- Fog colour follows the scene palette (green for menace, blue for storm). Backdrops are gradients, not photos.
- A flash lifts the planes by about 10 percent, brightens the fog slightly and washes the screen at 3 percent. Never a white full-screen flash.
- Lightning is its own reference: `lightning.md`.

## Motion rules that still apply

- Tokens for every duration and curve (`motion-tokens.mjs`). Entrances ease out, exits are shorter.
- Only transform and opacity on DOM; the canvas does the rest.
- Reduced motion: same story, no drift, no bobbing, no lightning, no fog movement. State changes (which scene is showing) stay visible.
- Sound is off unless the visitor turns it on.

## Performance

- Textures at most 2048 px on the long side where you can; total under 128 MB of GPU memory (`film-check` estimates it).
- Import three.js on demand so the first paint is not blocked. Stop the loop when the stage is off screen (the kit does).
- Test on a real GPU and a mid-range phone. Software rendering only proves it runs.

## What the kit gives you (the storm-and-iron film)

- **Camera moves** along the scroll (`camera: [{range, dz, ease}]`): push toward the first subject, settle wide for the next.
- **A floating part** (`float`): a cut-out emblem or prop in front of the subject, bobbing, rising a little as the scene comes in, with a soft glow behind it and short arcs crawling over it.
- **Eye glows and eye lightning**, sized from the eye spacing; the storm builds from a few quiet strikes to the full rate over the scene.
- **Haze** (drifting coloured light behind the canvas), 3D fog in front and behind, and dust.
- **Hints and captions**: a "Scroll" prompt that fades on the first scroll, one caption per scene plus one for the end card.
- **Reduced motion**: same story, no drift, bobbing, haze, lightning or pointer parallax.

## Files

`assets/film-kit/` holds `film-engine.ts` (the layered scene), `lightning.ts` and `ScrollFilm.tsx`. Install with `install-film-kit.mjs`, make the cut-outs with `prep-assets.mjs`, describe scenes in a config (`assets/film-example.config.json` is the one the storm-and-iron page runs on), check it with `film-check.mjs`. A test keeps the installed copy on that page identical to the kit.
