# Troubleshooting

| Symptom                           | Likely cause                                                  | Fix                                              |
| --------------------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| Stutter while animating           | animating layout properties (MU04)                            | use transform and opacity                        |
| Everything animates on any change | `transition: all` (MU02)                                      | list the properties                              |
| Feels mechanical                  | linear easing (MU03)                                          | ease-out for enter, ease-in for exit             |
| Feels slow                        | duration over base for small things, or exit as long as enter | use `fast`; make exits shorter                   |
| Wave of items drags on            | stagger total too long (MU06)                                 | cap with `--motion-stagger-max`                  |
| Flash of content before enter     | initial state set late                                        | set opacity 0 in CSS, not in an effect           |
| Text blurry after a scale         | scaling text                                                  | animate the container with opacity and translate |
| Complaints about motion sickness  | no reduced-motion path (MU05)                                 | use the generated media query                    |
| Dialog jumps                      | transform-origin wrong                                        | set it to the trigger or the centre              |
