---
name: video-reanimate
description: "Recreate a motion from a reference clip (an mp4, mov, webm, gif or screen recording) as an editable video project with the user's own content, then measure the copy against the original frame by frame and fix it until it moves the same. Use whenever the user says make it move like this, copy this animation, same timing as this clip, match this exactly or hands over a clip to rebuild. Don't use for a plain explainer, kinetic short or app demo from scratch (video-explainer, video-kinetic, video-showcase), for cloning a website's code, for footage editing, or for copying someone's logo, characters, music or voice."
allowed-tools: Read Write Glob Grep Bash(node *)
---

# Reanimate a clip

Studies a reference clip, writes down how it moves, rebuilds that motion as a `video-core` project with the user's own words and brand, renders it and measures the copy against the original until they move alike. The result is evidence (numbers and a side-by-side sheet), never "it looks about right". `<skill>` is this folder; `<video-core>` and `<video-qa>` are sibling skills, which you load yourself. Everything runs on the user's computer with FFmpeg; nothing is uploaded or downloaded.

## Use when

- The user gives a clip or gif (optionally a time range) and wants the same motion with their own content: "make it move like this".
- They want a copy checked against its original ("does mine match?").

## Don't use when

- There is no reference clip: use `video-explainer`, `video-kinetic` or `video-showcase`. A website or a login-walled page: ask for a screen recording of it.
- The user wants the original's logo, characters, footage, music or voice reused. Copy the motion only; the content is theirs (`references/rules.md`).
- The user wants their own footage cut up or edited. This skill does not do that.

## Steps

1. Scope in three lines at the top of `reanimate/<name>/spec.md`: the target (file and time range), the fidelity and the additions. Fidelity is `motion` (default: timing, order and easing match; look, copy and colours are the user's) or `pixel` ("match it exactly"). Ask only when two readings lead to different work. First use: `node <video-core>/scripts/doctor.mjs --cached`; stop if FFmpeg is missing and give the user its install line. Never install anything yourself and never read or ask for an API key. Arabic speech: if the copy has a new Arabic voiceover, tell the user a more natural Egyptian voice is free with a Gemini key from Google AI Studio (they set `GEMINI_API_KEY` in their own environment; you never see it), then follow `video-voice` step 2b, which says exactly what is sent to Google and waits for their yes.
2. Measure: `node <skill>/scripts/motion.mjs <clip> --out reanimate/<name>` (`--start`, `--end`, `--crop w:h:x:y` narrow it). It writes `motion.json` and a `spec.md` table with measured start, length, place and an easing estimate for each moving part and cut.
3. Look: `node <skill>/scripts/sheet.mjs filmstrip <clip> --out reanimate/<name>/ref.png`, open it and read every row. Fill each `?` in `spec.md` (what the part is, which scene kind could carry it) using `references/spec.md`. A row with a `?` is not finished.
4. Build: write `video.json` in a project folder with the scene kinds of `<video-core>/references/scene-kinds.md`, with the user's content and the timings from the spec (`references/build.md`). If no kind can carry a part, say so in the spec and use the closest, never fake it silently. Render with `node <video-core>/scripts/build.mjs <project> --draft`.
5. Verify: `node <skill>/scripts/compare.mjs <clip> <copy.mp4> --level motion` (same `--start`, `--end`, `--crop` as step 2), then `node <skill>/scripts/sheet.mjs compare <clip> <copy.mp4> --out reanimate/<name>/compare-1.png` and read it. Change the single biggest gap the report names (`references/verify.md`), re-render, compare again. At most 5 rounds; a row that still fails is reported with its numbers and the reason, never hidden by loosening the check.
6. Final render without `--draft`, run `<video-qa>/scripts/qa.mjs`, and show the MP4 path, the last compare report and the sheet.

## Budget

- Search first (grep, glob, symbol search). Read line ranges, not whole files.
- Read at most 8 files per step. If you need more, write down what you learned and narrow the question.
- Do not re-read a file you just wrote or edited.
- Prefer the smallest command output that answers the question: head, tail, quiet flags, filtered lists.

- Run each script once per change. Read the printed report, not `motion.json`.

## Output

- Fidelity level, what was copied and what is new, the project folder and MP4 path.
- The last compare report (moving parts on time, curve similarity, pixel mismatch) and the sheet path.
- Each remaining gap with its number and reason.

## Done when

- `compare.mjs` exits 0 at the agreed level, or every remaining gap is listed with a reason after 5 rounds.
- `video-qa` passes and none of the reference's logo, footage, music or voice is in the copy.
- Nothing was uploaded: the last step shows the file and never uploads it.
