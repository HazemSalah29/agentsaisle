# Assets for a film

## Rights first

Use only images you are allowed to use: your own, original artwork, CC0 or CC-BY packs (credit when required), or files a rights holder gave you. Never download or recreate characters, logos or likenesses from the web without permission, and do not fetch images for the user. If the user says they have permission, ask them to supply the files and write who granted it in `rightsNote`. `film-check` requires `rights` in the config.

Free original-friendly sources: Quaternius, Kenney, Poly Pizza (CC0 and CC-BY, licence shown per item).

## Cut-outs

1. **Mask.** On macOS: `node subject-mask.mjs photo.jpg photo-mask.png` (built-in Vision, runs locally). Elsewhere supply a transparent PNG or a mask from your own editor.
2. **Apply.** `node cutout.mjs --image photo.jpg --mask photo-mask.png --out photo-cut.png --fade 30,12,90` (needs ffmpeg). `--fade` feathers the left, right and bottom borders where the photo itself is cropped, so a body does not end in a straight edge.
3. **Look.** Place the PNG over a mid-grey and a coloured background. Remove stray specks (keep the largest blob), and check hair and cloth edges at 100 percent.
4. **Size.** 1500 to 2048 px on the long side is plenty; never upscale and call it sharp.

## Floating parts

To float a part (emblem, prop) the pixels under it must be filled, or the hole shows when it moves. Fill with a smooth blend and paint the light that would be behind it (a glow works well). Keep the part as its own PNG with its box in source pixels.

## Do not

- Do not alter faces. Light, lightning and glow go around and over them.
- Do not use hand-traced polygons for people when a mask is available: they cut hair and cloth badly.
- Do not keep licensed files in git. Put them in a git-ignored folder and switch them on with an environment variable.
