// Pure checks for a scroll-film config (see assets/film-kit/film-engine.ts). No network, no files run.

export const RIGHTS = ["original", "own", "cc0", "cc-by", "licensed"];
export const MAX_FLASHES_PER_SECOND = 3;
export const MAX_WASH = 0.1;

// A zero-width fade is a hard cut: 0 before it, 1 from there on.
const range01 = (v, a, b) =>
  b <= a ? (v >= b ? 1 : 0) : Math.min(1, Math.max(0, (v - a) / (b - a)));
/** Opacity of a scene at scroll position p. Same rule as sceneOpacity() in film-engine.ts. */
export function sceneOpacity(r, p) {
  return range01(p, r[0], r[1]) * (1 - range01(p, r[2], r[3]));
}

/** Strikes per second a scene's sky strength produces (strength 1 = one strike every 1.8 s, each with two return strokes). */
export function flashesPerSecond(skyStrength) {
  return skyStrength > 0 ? (skyStrength / 1.8) * 2 : 0;
}

/** Problems with a film config. `exists(file)` says whether an image file is present (omit to skip that check). */
export function checkFilm(cfg, exists) {
  const out = [];
  const bad = (rule, text) => out.push({ rule, text });
  if (!cfg || typeof cfg !== "object")
    return [{ rule: "FC00", text: "config must be a JSON object" }];
  const scenes = Array.isArray(cfg.scenes) ? cfg.scenes : [];
  if (!scenes.length) bad("FC01", "needs at least one scene");
  if (!RIGHTS.includes(cfg.rights))
    bad("FC02", `rights must be one of ${RIGHTS.join(", ")} (where the images come from)`);
  if (
    cfg.rights === "licensed" &&
    !(typeof cfg.rightsNote === "string" && cfg.rightsNote.trim().length >= 15)
  )
    bad(
      "FC02",
      'rights "licensed" needs a rightsNote (15+ characters) saying who granted permission',
    );
  const ids = new Set();
  let memory = 0;
  scenes.forEach((s, i) => {
    const at = `scene ${i + 1}${s?.id ? ` (${s.id})` : ""}`;
    if (!s || typeof s.id !== "string" || !s.id) return bad("FC03", `${at}: needs an id`);
    if (ids.has(s.id)) bad("FC03", `${at}: duplicate id`);
    ids.add(s.id);
    if (typeof s.image !== "string" || !/\.png$/i.test(s.image))
      bad("FC04", `${at}: image must be a transparent .png`);
    else if (exists && !exists(s.image)) bad("FC04", `${at}: ${s.image} not found`);
    if (s.float?.image && exists && !exists(s.float.image))
      bad("FC04", `${at}: ${s.float.image} not found`);
    const sz = s.size;
    if (!Array.isArray(sz) || sz.length !== 2 || !sz.every((n) => Number.isInteger(n) && n > 0))
      bad("FC05", `${at}: size must be [width, height] in pixels`);
    else {
      memory += sz[0] * sz[1] * 4;
      if (Math.max(...sz) > 4096)
        bad("FC05", `${at}: ${sz.join("x")} is over 4096 px; downscale it`);
    }
    const r = s.range;
    if (
      !Array.isArray(r) ||
      r.length !== 4 ||
      !r.every((n) => typeof n === "number" && n >= 0 && n <= 1) ||
      !(r[0] <= r[1] && r[1] <= r[2] && r[2] <= r[3])
    )
      bad(
        "FC06",
        `${at}: range must be four ascending numbers from 0 to 1 [in start, in end, out start, out end]`,
      );
    if (s.palette !== "blue" && s.palette !== "green")
      bad("FC07", `${at}: palette must be "blue" or "green"`);
    const lt = s.lightning;
    for (const k of ["sky", "eyes"]) {
      const v = lt?.[k];
      if (v !== undefined && !(typeof v === "number" && v >= 0 && v <= 1))
        bad("FC08", `${at}: lightning.${k} must be 0 to 1`);
      if (typeof v === "number" && k === "sky" && flashesPerSecond(v) > MAX_FLASHES_PER_SECOND)
        bad(
          "FC08",
          `${at}: ${flashesPerSecond(v).toFixed(1)} flashes per second is over ${MAX_FLASHES_PER_SECOND}`,
        );
    }
    if (lt?.eyes && !(Array.isArray(s.eyes) && s.eyes.length))
      bad("FC08", `${at}: lightning.eyes needs eyes positions`);
    if (s.glow !== undefined && !(typeof s.glow === "number" && s.glow > 0 && s.glow <= 1))
      bad("FC13", `${at}: glow must be a world size above 0 and at most 1`);
    const fl = s.float;
    if (fl) {
      if (typeof fl.image !== "string" || !/\.png$/i.test(fl.image))
        bad("FC13", `${at}: float.image must be a transparent .png`);
      if (
        !Array.isArray(fl.box) ||
        fl.box.length !== 4 ||
        !fl.box.every((n) => typeof n === "number" && n >= 0)
      )
        bad("FC13", `${at}: float.box must be [x, y, width, height] in source pixels`);
      else if (
        Array.isArray(sz) &&
        (fl.box[0] + fl.box[2] > sz[0] || fl.box[1] + fl.box[3] > sz[1])
      )
        bad("FC13", `${at}: float.box falls outside the ${sz.join("x")} image`);
      if (fl.z !== undefined && !(typeof fl.z === "number" && fl.z >= 0 && fl.z <= 3))
        bad("FC13", `${at}: float.z must be 0 to 3`);
      if (fl.bob !== undefined && !(typeof fl.bob === "number" && fl.bob >= 0 && fl.bob <= 0.4))
        bad("FC13", `${at}: float.bob must be 0 to 0.4 world units (more reads as shaking)`);
    }
  });
  // The stage must never be empty and a scene must not be half-visible forever.
  const valid = scenes.filter((s) => Array.isArray(s?.range) && s.range.length === 4);
  if (valid.length === scenes.length && scenes.length) {
    let gap = null;
    for (let n = 0; n <= 200; n++) {
      const p = n / 200;
      const body = cfg.end && p >= cfg.end[0] ? range01(p, cfg.end[0], cfg.end[1]) : 0;
      if (Math.max(body, ...valid.map((s) => sceneOpacity(s.range, p))) < 0.35) {
        gap = p;
        break;
      }
    }
    if (gap !== null)
      bad("FC09", `nothing is on screen around scroll ${gap.toFixed(2)}; overlap the scene ranges`);
  }
  if (typeof cfg.flash?.wash === "number" && cfg.flash.wash > MAX_WASH)
    bad(
      "FC10",
      `flash.wash ${cfg.flash.wash} is over ${MAX_WASH}; large bright flashes are a photosensitivity risk`,
    );
  if (memory > 128 * 1048576)
    bad(
      "FC11",
      `textures need about ${(memory / 1048576).toFixed(0)} MB of GPU memory; keep it under 128 MB`,
    );
  if (cfg.camera !== undefined) {
    const cam = Array.isArray(cfg.camera) ? cfg.camera : [];
    if (!Array.isArray(cfg.camera)) bad("FC14", "camera must be a list of moves");
    let total = 0;
    cam.forEach((m, i) => {
      if (
        !Array.isArray(m?.range) ||
        m.range.length !== 2 ||
        !(m.range[0] >= 0 && m.range[1] <= 1 && m.range[0] <= m.range[1]) ||
        typeof m.dz !== "number"
      )
        bad("FC14", `camera move ${i + 1}: needs range [from, to] within 0 to 1 and a numeric dz`);
      else total += m.dz;
    });
    if (cam.length && Math.abs(total) > 3)
      bad(
        "FC14",
        `camera moves add up to ${total.toFixed(1)} units; keep it within 3 so layers stay in frame`,
      );
  }
  const alts = cfg.alts;
  if (
    !Array.isArray(alts) ||
    alts.length < scenes.length ||
    alts.some((a) => typeof a !== "string" || a.trim().length < 8)
  )
    bad("FC12", "alts needs a description (8+ characters) for every scene");
  return out;
}

export function formatProblems(problems, cap = 40) {
  if (!problems.length) return ["film-check: clean"];
  const lines = problems.slice(0, cap - 2).map((p) => `${p.rule} ${p.text}`);
  if (problems.length > cap - 2) lines.push(`... and ${problems.length - (cap - 2)} more`);
  lines.push(`film-check: ${problems.length} problem(s)`);
  return lines;
}

/** ffmpeg arguments that apply a mask as alpha and feather the borders where the photo is cropped. */
export function cutoutArgs({ image, mask, out, fade = [0, 0, 0] }) {
  const [l, r, b] = fade.map((n) => Math.max(0, Math.round(n)));
  const parts = ["[1:v]format=gray[m]", "[0:v][m]alphamerge[a]"];
  if (l || r || b) {
    const f = [
      l && "min(1,X/" + l + ")",
      r && "min(1,(W-1-X)/" + r + ")",
      b && "min(1,(H-1-Y)/" + b + ")",
    ]
      .filter(Boolean)
      .join("*");
    parts.push(`[a]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*${f}'[o]`);
  } else parts.push("[a]null[o]");
  return [
    "-y",
    "-loglevel",
    "error",
    "-i",
    image,
    "-i",
    mask,
    "-filter_complex",
    parts.join(";"),
    "-map",
    "[o]",
    "-frames:v",
    "1",
    "-update",
    "1",
    out,
  ];
}
