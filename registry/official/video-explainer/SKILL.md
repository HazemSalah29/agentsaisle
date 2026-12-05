---
name: video-explainer
description: "Make a short explainer video from a plain request (\"explain how rate limiting works\"), rendered with Remotion on your own computer. A hook, then the mechanism shown working with real code, diagrams, request flows and simulations, a local voice, captions, and a checked MP4. Use whenever the user asks to explain an idea, algorithm, API, tool or trade-off as a video. Don't use for kinetic-type shorts, app demos, reels, cartoons, AI footage or uploading."
allowed-tools: Read Write Glob Grep Bash(node *)
---

# Video explainer

The user says what to explain in their own words; you make the best short the local tools allow: one idea, shown working, in a tested look so the video starts from something good instead of a blank page. `<skill>` is the folder that holds this SKILL.md; the engine and helpers are its sibling skills (`<video-core>`, `<video-write>`, `<video-explain>`, `<video-voice>`, `<video-qa>`, `<video-publish>`, `<video-brand>`), which you load yourself. The user never names them.

## Use when

- The user wants a short video that explains an idea, algorithm, API, tool or trade-off ("explain how X works", "a short on X", "X vs Y").
- The user asks what is possible, or why a tool is missing (run `doctor`).

## Don't use when

- The request is for bold words popping on a voice (`video-kinetic`), a demo of their own app (`video-showcase`), a reel or carousel (`animate-*`), cartoons, characters, AI-generated footage, footage editing, dubbing or a long video. Say in one sentence what this skill makes and name the nearest skill.
- The user wants a video uploaded. The last step prepares a pack to upload by hand; nothing is ever uploaded.
- The request needs a known character, a real person's likeness, someone else's footage or logo, or a fact you cannot source. Say no in one sentence and offer an original alternative.
- The folder is a code project that should not get video folders. Ask for an empty folder first.

## Steps

1. Tell the user the plan in at most three short lines: the format, the length (default 30 to 45 s, vertical 9:16), and what you need from them (the topic, the audience, a source for any number).
2. First use in a folder: `node <video-core>/scripts/doctor.mjs --cached`; no studio yet: `node <video-core>/scripts/init.mjs`. If the Remotion engine is missing, run `node <video-core>/scripts/engine.mjs setup` and give the user the two lines it prints. Never install anything yourself and never read or ask for an API key.
3. Ask only what the request lacks (topic, audience, brand colours). At most three questions, each with a default. If nobody is there to answer, take the defaults and say which.
4. Read `<video-core>/references/craft.md` once: it is the quality bar every video is held to. Then follow `references/chain.md`. Run `node <video-core>/scripts/pipeline.mjs projects/<slug>` between steps to see what is next.
5. Pause for the user only at the script and storyboard (once, before the voice) and the draft. Nothing else.
6. Draft first (`render.mjs --draft`), then review it as craft.md says: a contact sheet, the score card, and fixes until every score is 4 or more (at most 3 rounds). Use a separate reviewer agent when you can start one.
7. Render the final, run `video-qa`, and look at its contact sheet. If a check fails, name it and the step that fixes it, then go back.
8. Offer the publish pack (`video-publish`): show the MP4 path, the score card, the QA lines and the credits. Never upload.
9. Be honest about limits: synthetic voices are labelled, estimated word times can drift a little, and no one can promise a video will trend.

## Sound

- Sound: ask once per project (put it in the same short round as the other questions), save the answer, and never ask again. The options are 1 sound packs or the built-in effects, 2 music in code (an original score, ask the mood), 3 both, 4 the user's own licensed track (video formats), 5 silent. If nobody answers, take the default and say which. Rules and defaults: `video-music` `references/choice.md`. On a page whose `brand.md` says `niche: islamic` or `music: none`, never offer or suggest music: use option 1.
- Set the answer in `video.json` `style`: `music` is `"score"` for music in code (with `mood`), `"pulse"` for the old bed, `"none"` for no music; `sfx: false` turns the effects off. The table is in `video-music` `references/choice.md`.

## Budget

- Search first (grep, glob, symbol search). Read line ranges, not whole files.
- Read at most 8 files per step. If you need more, write down what you learned and narrow the question.
- Do not re-read a file you just wrote or edited.
- Prefer the smallest command output that answers the question: head, tail, quiet flags, filtered lists.

- Run each script once per change. Do not read the other skills' files to describe them; `pipeline.mjs` says what is next.
- Read `craft.md` once per video, not once per scene.

## Output

- The plan in three lines, then one line of progress per step.
- At the end: the video's path, its score card, its QA result and where the publish pack is.

## Done when

- The draft scored 4 or more on every line of the score card, the final render passed `video-qa`, and the user has the MP4 path.
- Nothing was installed, downloaded, uploaded or overwritten without the user's yes, and every on-screen claim came from the user or a source in `facts.md`.
