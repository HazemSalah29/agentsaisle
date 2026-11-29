# Building the copy

- Work in a project folder made by `<video-core>/scripts/init.mjs` (or an existing one). The copy is a `video.json` (`<video-core>/references/video-json.md`); its scene order and `duration` follow the spec's start times.
- Content is the user's: their words, numbers and brand file. Never the original's text, logo, images, footage, music or voice.
- Match timing first (scene lengths, when each item enters), then easing, then layout. Scene kinds carry their own entrance motion, so choose the kind whose motion is closest rather than stacking scenes.
- Set the analysis size and rate once: render the copy at the reference's frame rate when you can (30 fps is the default of the checks). A draft render is half size; that is fine, because `compare.mjs` reads both clips at the same small size.
- Anything the scene kinds cannot do (a custom shape morph, a 3D object) goes in the report as a known gap with the nearest substitute used.
