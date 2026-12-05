# Motion personalities

Pick one per project. `motion-tokens.mjs --list` prints this table; the numbers live in `scripts/_motion.mjs`.

| Personality | Fits                          | Base duration | Enter curve                     | Stagger | Travel |
| ----------- | ----------------------------- | ------------- | ------------------------------- | ------- | ------ |
| calm        | product UI, dashboards, forms | 240 ms        | strong ease-out                 | 50 ms   | 12 px  |
| snappy      | tools, dense apps             | 180 ms        | sharp ease-out                  | 30 ms   | 8 px   |
| playful     | consumer apps, onboarding     | 320 ms        | ease-out with a small overshoot | 70 ms   | 20 px  |
| premium     | brand sites, launches         | 400 ms        | long deceleration               | 80 ms   | 24 px  |

## Choosing

- Unsure: `calm`. A user waits less than they notice; they notice jank immediately.
- Overshoot (playful) only on small, friendly elements: chips, badges, toggles. Never on dialogs for destructive actions or on text blocks.
- Scale durations with distance: a 400 px move needs about 1.5 times the base duration, a 50 px move about 0.8 times.
- Entrances run longer than exits (about 1.5 to 1). The user is waiting for the new thing, not the old one.

## Duration roles

`instant` hover and press; `fast` small state changes (toggle, tooltip); `base` most enters and exits; `slow` large panels and dialogs on big screens; `hero` one rare showpiece per screen.
