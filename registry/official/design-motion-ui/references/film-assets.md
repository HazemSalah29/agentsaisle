# Assets for a film

## Rights first

Use only images you are allowed to use: your own, original artwork, CC0 or CC-BY packs (credit when required), or files a rights holder gave you. Never download or recreate characters, logos or likenesses from the web without permission, and do not fetch images for the user. If the user says they have permission, ask them to supply the files and write who granted it in `rightsNote`. `film-check` requires `rights` in the config.

Free original-friendly sources: Quaternius, Kenney, Poly Pizza (CC0 and CC-BY, licence shown per item).

## Cut-outs

1. **Mask.** On macOS: `node subject-mask.mjs photo.jpg photo-mask.png` (built-in Vision, runs locally, nothing uploaded). Elsewhere supply a mask from your own editor: white is the subject.
2. **Cut.** `node prep-assets.mjs --photo photo.jpg --mask photo-mask.png --name hero --out public/film --fade 30,12,90` (needs ffmpeg). It smooths and slightly erodes the mask edge, keeps only the main subject (stray specks are dropped), and feathers the left, right and bottom borders where the photo itself is cropped, so a body does not end in a straight edge. Output: `hero-cut.png`.
3. **Look.** Place the PNG over a mid-grey and a coloured background. Check hair and cloth edges at 100 percent. Raise `--erode` (up to 0.9) to cut closer, lower it to keep fine hair.
4. **Size.** 1500 to 2048 px on the long side is plenty; never upscale and call it sharp. `film-check` estimates GPU memory.

## Floating parts

A part that floats in front of the subject (an emblem, a prop) needs its own PNG and a clean hole behind it, or the hole shows when it moves.

1. Paint a second mask for the part only (white where the part is, black elsewhere, leaving out anything in front of it such as fingers).
2. Add `--float-mask part-mask.png --float-name part --fill "#3cdc64"` to the `prep-assets` command. It writes `part.png` (cropped, soft edge), fills the hole in the subject's cut-out from its surroundings, paints the light that was behind it (the `--fill` colour), and prints the part's `box [x, y, width, height]`.
3. Put that box in the scene's `float` in the config. The hole fill is a smooth blend, not a retouch: it is meant to be covered by the part and hidden by motion.

## Licensed art in a public repository

Keep licensed files in a git-ignored folder and switch them on with an environment variable (the storm-and-iron page uses `NEXT_PUBLIC_STORM_PHOTOS`). With the variable off, show original art or a plain fallback, so the deployed site never carries files you cannot publish.

## Do not

- Do not alter faces. Light, lightning and glow go around and over them.
- Do not use hand-traced polygons for people when a mask is available: they cut hair and cloth badly.
- Do not hide a dark rectangle: if a part floats, fill the hole (see above).
- Do not keep licensed files in git. Put them in a git-ignored folder and switch them on with an environment variable.
