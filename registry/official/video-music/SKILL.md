---
name: video-music
description: "Part of the video skills (loaded by video-explainer, video-kinetic, video-showcase and the animate reel looks, not run directly): composes an original score in code (mood, key, tempo, one section per scene) as a WAV file, and holds the rule for asking the user to choose between sound packs and music in code."
user-invocable: false
allowed-tools: Read Write Glob Bash(node *)
---

# Video music

Writes an original score as a WAV from maths: a pad, a bass, a short melody that comes back in every section, soft percussion and risers. The same options give the same file, there are no samples and no licence to track, and nothing is downloaded. `<skill>` below is the folder that holds this SKILL.md.

## Use when

- A video or reel needs music and the user chose "music in code" (or "both") in the sound question.
- A format asks which sound to use: follow `references/choice.md`.

## Don't use when

- The user picked sound packs, built-in effects, their own track or silence.
- The page is `niche: islamic` or `music: none` in `brand.md`: no music, no offer, no mention.
- The user wants a specific song, a copy of a tune or a real artist's style. Say no in one sentence and offer an original mood.

## Steps

1. Ask the sound question once as `references/choice.md` says. If the answer has no music, stop here.
2. Pick a mood from `references/moods.md` (`node <skill>/scripts/compose.mjs --moods` lists them). Ask only if the topic does not suggest one.
3. Turn the scenes into sections: one per scene, in seconds, with an energy from 0 (bare) to 1 (full). Keep the quiet part under the hook and the biggest section on the turn.
4. Check without writing: `node <skill>/scripts/compose.mjs --mood calm --sections 6,10:0.9,8:0.4 --check`.
5. Write it: add `--out <project>/score.wav` (it never replaces a file without `--force`). The video skills call it for you from `style.music: "score"`; reels run it in the build step.
6. Tell the user the mood, the length and that they should listen once. Offer another mood or seed (`--seed`) if it is not right.

## Budget

- Search first (grep, glob, symbol search). Read line ranges, not whole files.
- Read at most 8 files per step. If you need more, write down what you learned and narrow the question.
- Do not re-read a file you just wrote or edited.
- Prefer the smallest command output that answers the question: head, tail, quiet flags, filtered lists.

- Run `compose.mjs` once per change. Do not open the WAV or `score.mjs`.

## Output

- The path of `score.wav`, the mood, bpm and length, and the fingerprint line from `--check`.
- A note that the score is original, made in code, and needs no credit.

## Done when

- `compose.mjs` exits 0, the file length matches the video, and the user has heard it or knows to.
