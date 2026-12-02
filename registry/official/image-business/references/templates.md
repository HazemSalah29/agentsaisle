# Templates and their data keys

Required keys must be present; optional ones are left out when unknown. Keys ending in `Image` or `Logo` are file paths relative to where you run the command. The brand supplies `brandName` and `brandLogo`.

| Template      | Required                           | Optional                                                                                                                                                   | Best presets                    |
| ------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| product-shot  | productName, productImage, alt     | tagline, eyebrow                                                                                                                                           | social-square, web-1x, print-a5 |
| headshot      | personName, role, photoImage, alt  | focus (CSS position, default `50% 25%`)                                                                                                                    | social-portrait, print-card     |
| social-post   | headline, eyebrow, alt             | subline, cta, photoImage, center (any value: centred text and a large `#` mark, for posts without a photo)                                                 | social-square, social-portrait  |
| banner        | headline, photoImage, alt          | subline, cta                                                                                                                                               | banner-wide, linkedin-cover     |
| ad            | headline, photoImage, alt          | subline, cta, offer                                                                                                                                        | social-portrait, print-a5       |
| hero          | headline, eyebrow, photoImage, alt | subline, cta                                                                                                                                               | web-1x, web-2x                  |
| brand-scene   | alt                                | scene (`workspace`, `service`, `industry`), title                                                                                                          | link-preview, web-1x            |
| device-mockup | headline                           | layout (`phone`, `phones`, `laptop`), phoneImage, phone2Image, phone3Image, laptopImage, alt, eyebrow, subline, cta, top (e.g. `36%`, where devices start) | social-portrait, social-story   |

Language: add `"lang": "ar"` (also he, fa, ur) to the data and the page switches to right-to-left with logical layout; Arabic gets no letter-spacing so letters stay joined. Text you write in Arabic is a draft: recommend a native speaker check it, and keep brand and product names as the owner writes them.

Presets: web-1x 1600x900, web-2x 3200x1800, social-square 1080x1080, social-portrait 1080x1350, social-story 1080x1920, link-preview 1200x630, banner-wide 1500x500, linkedin-cover 1584x396, print-a4 2480x3508, print-a5 1748x2480, print-letter 2550x3300, print-card 1050x600 (the print ones are tagged 300 dpi). `--size WxH --scale N` makes a custom size.

Adding a template: copy one in `assets/templates/`, use `{{key}}` for text, `[[key]]...[[/key]]` for optional parts, sizes in `calc(var(--u) * N)`, and colours from the `--brand-*` variables. Add its name to `listTemplates()` in `scripts/render.mjs`.

Device mockups: the screens are the user's own screenshots (phone 390x844 at 3x, laptop 1440x900 at 2x, taken with Playwright). Use a clean state: scroll past sticky-header overlap, hide or replace placeholder phone numbers, emails and test data before capture, and never edit prices, ratings or counts. `phones` puts `phoneImage` in front with the other two fanned behind; `laptop` puts `phoneImage` overlapping the laptop.
