# Moods and sections

`node <skill>/scripts/compose.mjs --moods` prints this table with the default key and tempo.

| Mood      | Feels like                          | Good for                                | Drums              |
| --------- | ----------------------------------- | --------------------------------------- | ------------------ |
| `calm`    | a quiet room, slow bells            | explainers on a gentle idea, reflection | none               |
| `warm`    | friendly, a soft pulse              | product tours, how-tos                  | shaker             |
| `bright`  | light and forward                   | launches, good news                     | kick and hats      |
| `tense`   | dark, a held breath                 | a problem, a risk, a warning            | soft pulse         |
| `epic`    | wide, rising, big hits at the turns | a reveal, a big claim                   | taiko on the turns |
| `playful` | bouncy, short notes                 | fun topics, social shorts               | kick and hats      |

## Sections

One section per scene or beat group, in seconds, with an energy from 0 (only the pad) to 1 (everything).

- Under about 0.15 only the pad plays. Bass joins above 0.12, drums above 0.3, and a section that is 0.3 louder than the one before it gets a riser in the bar before.
- Quiet under the hook, build through the middle, the biggest section on the turn, an easy last section: for example `--sections 5:0.3,12:0.6,10:0.9,6:0.4`.
- The sections must add up to the length of the video. For a video, the render takes them from the scene lengths; for a reel, from the beat table.
- Longest piece: 300 seconds and 64 sections.

## Tuning

- `--seed N` gives a different melody and rhythm with the same mood. Same seed, same bytes.
- `--key` takes a note (`C`, `F#`, `Bb`); the mode comes from the mood. `--bpm` takes 50 to 200.
- The score peaks at -6 dBFS. Mix it under voice and effects; the video render already ducks it, and the reel mixer ducks it under the voice.
