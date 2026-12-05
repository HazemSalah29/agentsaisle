# The sound choice

Ask once per project, in the same short round as the other questions. Save the answer where the project keeps its settings (a video's `video.json` `style`; a reel's `brand.md` `music:` line and the reel's sound plan) and never ask again unless the user changes their mind.

## The five options

| #   | Choice                          | Video formats (explainer, kinetic, showcase)                            | Reels (`animate-*`)                                                      |
| --- | ------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1   | Sound packs or built-in effects | `style.music: "none"` with `sfx` on: the built-in effects only          | The CC0 SFX Kit and a calm bed from `bed.txt` (the reel's current sound) |
| 2   | Music in code                   | `style.music: "score"`, `style.mood`, optional `style.key`, `style.bpm` | `score.wav` from `compose.mjs`, no calm bed                              |
| 3   | Both                            | `style.music: "score"` and `sfx` on                                     | `score.wav` plus sparse kit effects, no calm bed                         |
| 4   | My own track                    | `music.asset` with its licence in `assets` (already supported)          | Not offered                                                              |
| 5   | Silent                          | `style.music: "none"`, `sfx: false`                                     | No bed, no effects                                                       |

Say it in plain words, one line each, for example: "Sound: 1 sound packs and effects, 2 music in code (an original score), 3 both, 5 none. I suggest 2 with a warm mood."

## Defaults when nobody answers

- Video formats: 2 (the generated score), mood from the topic. Say so in one line.
- Reels: 1 (what reels have always done). Say so in one line.

## Pages that must not get music

- `brand.md` with `niche: islamic`, or `music: none`: options 2, 3 and the offer itself are withheld. Do not mention that music exists. The answer is 1 (or 5 if the user asks for silence).
- `music: allowed` is the only value that lets a reel page see options 2 and 3. A missing `music:` line on any other niche counts as `allowed`; ask once and write the line.

## After the answer

- Never choose a mood that fights the topic (no `playful` for a warning). When unsure, pick `warm` or `calm` and say so.
- The score is original and made in code: `credits.mjs` says so, nothing needs a credit.
- Tell the user to listen once; this skill cannot hear the result.
