---
name: video-showcase
description: "Make a product showcase video from the user's own running app or site, rendered with Remotion on your own computer: a scripted browser recording with a cursor, a device frame, a camera that follows the action, callouts and cuts on the beat. Use whenever the user wants a demo or walkthrough of their own app or website, or has a screen recording to polish. Don't use for other people's apps or sites, native desktop apps, explainers (video-explainer), kinetic-type shorts (video-kinetic), reels or uploading."
allowed-tools: Read Write Glob Grep Bash(node *)
---

# Video showcase

Turns a demo script into a polished screen demo. The recording, cursor path, camera and ripples all come from one interaction log, so the film shows what really happened. `<skill>` is the folder that holds this SKILL.md; `<video-core>`, `<video-write>`, `<video-voice>`, `<video-qa>`, `<video-publish>` and `<video-brand>` are sibling skills, which you load yourself.

## Use when

- The user has an app running on their machine (or their own deployed site) and wants a demo video of it.
- The user wants a demo of their own app, or has a screen recording and wants zooms, a cursor, a device frame or beat-timed cuts.

## Don't use when

- The app or site is not theirs. `capture.mjs` records localhost, or an own site with a stated reason; do not work around that.
- The demo needs a native desktop app, a real mouse cursor or sound from the app. Say it cannot.
- The user wants an explainer (`video-explainer`), a kinetic-type short (`video-kinetic`), a reel (`animate-*`), or another product's look, footage or logo. Name the right skill or offer original work.
- The page needs a real password, card or key typed. Use dummy data on a normal field.

## Steps

1. First use in a folder: `node <video-core>/scripts/doctor.mjs --cached`; no studio yet: `node <video-core>/scripts/init.mjs`. If the Remotion engine is missing, run `node <video-core>/scripts/engine.mjs setup` and give the user the two lines it prints. Never install anything yourself and never read or ask for an API key. Tell the user the plan in at most three short lines.
2. `node <skill>/scripts/status.mjs <project>` shows what exists and what is next.
3. Get or write `demo.md` (`references/demo-script.md`). Show it to the user and wait for approval: it drives a browser on their app.
4. `node <skill>/scripts/capture.mjs --url <app> --script demo.md --out <project>/capture`. If it says the library is missing, give the user its install line and stop; never install it. A failed step names the line to fix.
5. `node <skill>/scripts/plan.mjs --log capture/interaction-log.json --video capture/capture.webm --out assets/demo.mp4 --into video.json --scene demo --device laptop` (`--device phone` only for a site recorded at a phone size; a wide recording on a 9:16 video gets a taller window that follows the cursor). It writes the narration times (`narrationAt`) from each `say` into the scene. Then add `callouts` to the scene: one per feature, 2 to 4 words, at the time its line starts.
6. Add title or list scenes for the features, then, if the user has a licensed track, `node <skill>/scripts/beats.mjs --audio <track> --out beats.json --into video.json --snap` (`references/workflow.md`).
7. `node <video-core>/scripts/check.mjs <project>`, then `render.mjs --draft`; look at one frame per scene before the final render.
8. Write the hook and the close as `references/workflow.md` says, then voice (`video-voice`), the final render and `video-qa`. Offer the publish pack (`video-publish`). Never upload.

## Sound

- Sound: ask once per project (put it in the same short round as the other questions), save the answer, and never ask again. The options are 1 sound packs or the built-in effects, 2 music in code (an original score, ask the mood), 3 both, 4 the user's own licensed track (video formats), 5 silent. If nobody answers, take the default and say which. Rules and defaults: `video-music` `references/choice.md`. On a page whose `brand.md` says `niche: islamic` or `music: none`, never offer or suggest music: use option 1.
- Set the answer in `video.json` `style`: `music` is `"score"` for music in code (with `mood`), `"pulse"` for the old bed, `"none"` for no music; `sfx: false` turns the effects off. The table is in `video-music` `references/choice.md`.

## Budget

- Search first (grep, glob, symbol search). Read line ranges, not whole files.
- Read at most 8 files per step. If you need more, write down what you learned and narrow the question.
- Do not re-read a file you just wrote or edited.
- Prefer the smallest command output that answers the question: head, tail, quiet flags, filtered lists.

- Run each script once per change. Do not read `interaction-log.json` or the scene props by hand; `plan.mjs` summarises them.

## Output

- The status table, the demo script as approved, and each script's printed summary.
- The film's length, camera moves, clicks and, for beats, the tempo and how many scene lengths moved.

## Done when

- `capture.mjs` and `plan.mjs` ran, `check.mjs` exits 0 and a draft frame of the `screen` scene was looked at.
- Nothing was installed or fetched, no other site was recorded, and any proof number or quote in the film is in `facts.md`.
