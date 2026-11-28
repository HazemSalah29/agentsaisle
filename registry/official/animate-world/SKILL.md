---
name: animate-world
description: "Make a motion-graphics Instagram reel (1080x1920 MP4 with sound) set in a built scene: isometric rooms and islands, voxel dioramas, low-poly valleys, wireframe terrain, oil-paint rooms and frosted glass. Use when the user asks for a reel with a 3D, isometric, low-poly or diorama look, or types /animate-world. Don't use for characters that act (use animate-story), hand-drawn looks, AI video or uploading."
disable-model-invocation: true
allowed-tools: Read Write Glob Grep Bash(node *) Bash(python3 *) Bash(bash *)
---

# Animate: World

Makes a reel for the user's page in one family of looks: 3D and isometric scenes. The chain (checked source, story, look, storyboard, build, sound and checks) is the shared reel kit `animate-reel`; this skill supplies the 9 recipes. `<skill>` is the folder that holds this SKILL.md and `<animate-reel>` is its sibling reel kit.

## Use when

- The user wants a reel, an animated lesson or a carousel cover in this family: isometric rooms and islands, voxel dioramas, low-poly valleys, wireframe terrain, a moving oil painting, frosted glass panes, a road through the years.
- The user types `/animate-world`, or says what they want and it fits this family.

## Don't use when

- The user wants characters that act (`animate-story`), hand-drawn looks (`animate-sketch`), paper and print looks (`animate-paper`), gilded looks (`animate-ornament`) or light and abstract looks (`animate-atmosphere`). Say which skill makes it and the line to add it (`aisle add <name>`); if it is installed, use it instead.
- The user wants AI video, AI images, a real person's likeness, a known character, a drawn prophet (Islamic pages) or someone else's footage or logo. Say no in one sentence and offer an original alternative.
- The user wants a video uploaded. Nothing is ever uploaded.

## Steps

1. Read `<animate-reel>/SKILL.md` and follow it from its Steps: doctor, studio folder, brand interview, the chain and the question round. It runs the five stops with the user's yes at each.
2. At the look step (`animate-reel-style`), pitch only from `<skill>/references/style-index.md`. Draw each key still and the build from the recipe's working page in `<skill>/assets/styles/`, never from a blank page. Offer another family's recipes only if the user asks to mix and that family is installed (`../animate-*/references/style-index.md`).
3. Open at most two recipes (`<skill>/references/style-<slug>.md`). A recipe is a look, not a set of props: any topic can use any recipe.
4. Everything else (rules, sound, checks, caption, notes) is the reel kit's: do not copy it here.

## Budget

- Search first (grep, glob, symbol search). Read line ranges, not whole files.
- Read at most 8 files per step. If you need more, write down what you learned and narrow the question.
- Do not re-read a file you just wrote or edited.
- Prefer the smallest command output that answers the question: head, tail, quiet flags, filtered lists.

- Do not open the recipes' working pages to describe them; open one only to start a still or the build from it.

## Output

- A progress checklist in each reply, then one stop per step.
- At the end: the MP4 path in `03 - export/<date>-<slug>/`, the poster, the check reports, and the caption.

## Done when

- The user said yes at every stop and has the final MP4 and caption, and the look came from this family's recipes or one the user asked to mix in.
- Every number and quote on screen traces to a source the reel's `script.md` records, and nothing was installed, uploaded or overwritten without the user's yes.
