# Reading the report

`compare.mjs` reads both clips the same way (same rate, size, range) and checks four things. Fix one per round.

| Line         | Fails when                                                                                                             | Usual fix                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| moving parts | a part starts or ends more than the level allows (80 ms motion, 40 ms pixel), is missing, or the copy has an extra one | move that scene's start or length in `video.json`; add the missing part; remove the extra scene motion |
| motion curve | the change over time is not alike (similarity under 0.8, or 0.9 for pixel)                                             | the easing or the rhythm is off: compare the middle frames in the sheet                                |
| pixels       | mean mismatch over the limit (pixel level only, 3%)                                                                    | layout, colour or size: read the third column of the sheet, which shows the difference                 |
| length       | the clips differ in length by more than the timing limit                                                               | trim or extend the last scene or hold                                                                  |

The sheet shows, for each moment, the reference, the copy and their difference (bright = different). Look at it every round: the numbers say something is off, the sheet says what.

The checks measure motion and pixels of small grey frames. They do not judge taste, text correctness or sound. Two clips can pass and still differ in colour at the motion level; that is allowed unless the user asked for pixel fidelity.
