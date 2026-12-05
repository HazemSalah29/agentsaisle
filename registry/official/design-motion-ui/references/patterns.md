# Patterns

Properties: animate `transform` and `opacity`. Width, height, top, left, margin and padding trigger layout; use a `transform` or the `grid-template-rows` trick instead.

| Pattern             | Motion                                                | Duration               | Easing            |
| ------------------- | ----------------------------------------------------- | ---------------------- | ----------------- |
| Entrance            | fade + translate by travel                            | base                   | enter             |
| Exit                | fade + translate 8 px                                 | fast                   | exit              |
| Hover               | colour or 2 px lift                                   | instant                | move              |
| Press               | scale 0.96, back                                      | instant, fast          | exit, enter       |
| Toast               | slide up + fade, auto exit                            | base in, fast out      | enter, exit       |
| Dialog              | scrim fade, panel scale 0.96 and rise                 | fast scrim, base panel | move, enter       |
| Dropdown            | fade + scale from the trigger                         | fast                   | enter             |
| List insert         | height via grid rows, then fade                       | base                   | move              |
| Skeleton to content | cross-fade, no slide                                  | fast                   | move              |
| Loading             | spinner linear; progress linear; text shimmer ambient | loop                   | linear or ambient |
| Error               | short horizontal shake, 3 swings                      | slow                   | move              |

Rules

- Important state changes never rely on opacity alone; pair with position, scale or colour.
- Linear easing only for things that move at constant speed: spinners, progress bars.
- No animation longer than 1200 ms unless it loops. `motion-lint` flags it (MU01).
- Pointer-only hover effects need a focus-visible equivalent.
