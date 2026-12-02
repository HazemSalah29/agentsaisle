---
name: image-business
description: Make sharp, on-brand business images (product shots, team portraits, social posts, banners, ads, website heroes, illustrated brand scenes) from the user's own photos and brand colours, rendered at exact sizes with print and web export sets. Use when the user asks for professional marketing or business imagery. Do not use to invent photographs, generate faces, or recreate other brands' logos.
disable-model-invocation: true
model: sonnet
effort: medium
allowed-tools: Read Write Edit Glob Grep Bash(node *) Bash(npx playwright *)
---

# Business images

Code-rendered: HTML templates drawn by headless Chrome, so text, logos and colours are exact and the result is sharp at any size. It composes the user's real photos; it cannot create photographs. Scenes it draws itself are illustrations, not photos.

## Use when
- The user wants a product shot, team portrait, social post, banner, ad, website hero or brand illustration for a business.
- They need exact sizes: web, retina, social, or print at 300 dpi.

## Don't use when
- They want a photoreal image from a description (use an image generator they have; this skill can then frame and export its output).
- They ask for a real person's likeness they have no photo of, another company's logo or trademarked characters. Offer an original design instead.
- They want a video or a full website (use the video or design skills).

## Steps
1. Brand: if `image.brand.json` is missing, ask for name, primary colour, background and text colours, optional accent and logo file, then run `node <skill>/scripts/brand.mjs init ...`. Fix any contrast problem it reports.
2. Pick the template from the request: `product-shot`, `headshot`, `social-post`, `banner`, `ad`, `hero`, `brand-scene`. Read `references/shot-recipes.md` and tell the user what photo to supply (tight crop, transparent PNG for products, 2x the final width).
3. Write a data JSON per image (keys in `references/templates.md`). Use only facts the user gave; leave out optional keys rather than inventing prices, ratings or claims. Always write an `alt` text.
4. Check the sources: `node <skill>/scripts/check-image.mjs --source <photo> --need <WxH>`. If it warns, ask for a bigger photo; never upscale and call it HD.
5. Render: `node <skill>/scripts/render.mjs --template T --data d.json --preset P --out out/` (a preset, a comma list, or a group: `web`, `social`, `print`). Use `--format jpg` for photos on the web.
6. Look at every output image. Fix crops (`focus`), copy length and contrast, then render again.
7. Verify: `node <skill>/scripts/check-image.mjs out/*.png --preset P`. Fix every FAIL.

## Budget
- Search first (grep, glob, symbol search). Read line ranges, not whole files.
- Read at most 8 files per step. If you need more, write down what you learned and narrow the question.
- Do not re-read a file you just wrote or edited.
- Prefer the smallest command output that answers the question: head, tail, quiet flags, filtered lists.
- Read a template file only to add a new one; `references/templates.md` lists each template's keys.

## Output
- List of files with sizes and dpi, the alt text file next to each, and what the user still must provide or review. Say that the brand and photos are theirs.

## Done when
- check-image reports no FAIL for every output, and text is readable at the smallest size.
- You looked at each image.
- Photos used are ones the user supplied and may use; no real person's likeness was invented.
