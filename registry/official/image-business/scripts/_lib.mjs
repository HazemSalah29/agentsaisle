// Shared, pure helpers for the image-business scripts: presets, brand checks, template filling and
// image header reading/writing. No network, nothing is executed from user files; everything is read as text or bytes.

/** Output sizes. `scale` is the device scale factor: the page is laid out at w/scale by h/scale CSS px. */
export const PRESETS = {
  "web-1x": { w: 1600, h: 900, scale: 1, dpi: 72, group: "web" },
  "web-2x": { w: 3200, h: 1800, scale: 2, dpi: 144, group: "web" },
  "social-square": { w: 1080, h: 1080, scale: 1, dpi: 72, group: "social" },
  "social-portrait": { w: 1080, h: 1350, scale: 1, dpi: 72, group: "social" },
  "social-story": { w: 1080, h: 1920, scale: 1, dpi: 72, group: "social" },
  "link-preview": { w: 1200, h: 630, scale: 1, dpi: 72, group: "social" },
  "banner-wide": { w: 1500, h: 500, scale: 1, dpi: 72, group: "social" },
  "linkedin-cover": { w: 1584, h: 396, scale: 1, dpi: 72, group: "social" },
  "print-a4": { w: 2480, h: 3508, scale: 2, dpi: 300, group: "print" },
  "print-a5": { w: 1748, h: 2480, scale: 2, dpi: 300, group: "print" },
  "print-letter": { w: 2550, h: 3300, scale: 2, dpi: 300, group: "print" },
  "print-card": { w: 1050, h: 600, scale: 1, dpi: 300, group: "print" },
};

/** Preset names for a comma list. A group name ("web", "social", "print") expands to its presets. */
export function resolvePresets(list) {
  const out = [];
  for (const raw of String(list).split(",")) {
    const name = raw.trim();
    if (!name) continue;
    if (PRESETS[name]) out.push(name);
    else {
      const group = Object.keys(PRESETS).filter((k) => PRESETS[k].group === name);
      if (!group.length)
        throw new Error(`unknown preset "${name}". Known: ${Object.keys(PRESETS).join(", ")}`);
      out.push(...group);
    }
  }
  return [...new Set(out)];
}

export function parseSize(text) {
  const m = /^(\d{1,5})x(\d{1,5})$/.exec(String(text).trim());
  if (!m) throw new Error(`size must look like 1080x1080, got "${text}"`);
  return { w: Number(m[1]), h: Number(m[2]) };
}

// ---- brand -------------------------------------------------------------------------------------------------

export const DEFAULT_FONT =
  "'Helvetica Neue', Helvetica, Arial, 'Geeza Pro', 'Noto Sans Arabic', Tahoma, sans-serif";

export function hexToRgb(hex) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

export function luminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The text colour (white or near-black) that reads best on a background. */
export function onColor(bg) {
  return contrast("#ffffff", bg) >= contrast("#111111", bg) ? "#ffffff" : "#111111";
}

/** Problems in a brand object; an empty list means it is usable. */
export function validateBrand(brand) {
  const problems = [];
  if (!brand || typeof brand !== "object") return ["brand file is not an object"];
  if (!brand.name || typeof brand.name !== "string") problems.push("name is required");
  const c = brand.colors ?? {};
  for (const k of ["primary", "background", "text"]) {
    if (!hexToRgb(c[k])) problems.push(`colors.${k} must be a hex colour like #1a73e8`);
  }
  if (c.accent !== undefined && !hexToRgb(c.accent))
    problems.push("colors.accent must be a hex colour");
  if (!problems.length) {
    if (contrast(c.text, c.background) < 4.5)
      problems.push(
        `text on background is ${contrast(c.text, c.background).toFixed(2)}:1 (needs 4.5:1)`,
      );
    const best = Math.max(contrast("#ffffff", c.primary), contrast("#111111", c.primary));
    if (best < 4.5)
      problems.push(`primary ${c.primary} cannot carry readable text (best ${best.toFixed(2)}:1)`);
  }
  for (const k of ["display", "body"]) {
    const f = brand.fonts?.[k];
    if (f !== undefined && (typeof f !== "string" || /[{};<>]|url\(/i.test(f)))
      problems.push(`fonts.${k} must be a plain font-family list (no braces, urls or tags)`);
  }
  return problems;
}

/** CSS custom properties for a brand, injected ahead of a template's own styles. */
export function brandCss(brand) {
  const c = brand.colors;
  const accent = c.accent ?? c.primary;
  return (
    `:root{--brand-primary:${c.primary};--brand-bg:${c.background};--brand-text:${c.text};` +
    `--brand-accent:${accent};--on-primary:${onColor(c.primary)};--on-accent:${onColor(accent)};` +
    `--font-display:${brand.fonts?.display ?? DEFAULT_FONT};--font-body:${brand.fonts?.body ?? DEFAULT_FONT};}`
  );
}

// ---- templates ---------------------------------------------------------------------------------------------

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

const IMAGE_KEY = /(Image|Logo)$/;

/**
 * Fill a template. `{{key}}` is replaced by the escaped value, `[[key]]...[[/key]]` is kept only when the value
 * is non-empty. Keys ending in Image or Logo are file paths, turned into file URLs by `toUrl`.
 */
export function fillTemplate(html, data, toUrl = (p) => p) {
  const value = (k) => {
    const v = data[k];
    if (v === undefined || v === null || v === "") return "";
    return IMAGE_KEY.test(k) ? toUrl(String(v)) : String(v);
  };
  let out = html.replace(/\[\[(\w+)\]\]([\s\S]*?)\[\[\/\1\]\]/g, (_, k, body) =>
    value(k) ? body : "",
  );
  out = out.replace(/\{\{(\w+)\}\}/g, (_, k) => escapeHtml(value(k)));
  return out;
}

/** Placeholders a template still needs: `{{keys}}` outside any optional block. */
export function requiredKeys(html) {
  const stripped = html.replace(/\[\[(\w+)\]\]([\s\S]*?)\[\[\/\1\]\]/g, "");
  return [...new Set([...stripped.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))];
}

// ---- image headers -----------------------------------------------------------------------------------------

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const PPM_PER_DPI = 39.3701;

/** { type, width, height, dpi } read from the header bytes of a PNG or JPEG, or null for anything else. */
export function readImageInfo(buf) {
  if (buf.length > 24 && PNG_SIG.every((b, i) => buf[i] === b)) {
    const info = {
      type: "png",
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
      dpi: null,
    };
    let p = 8;
    while (p + 12 <= buf.length) {
      const len = buf.readUInt32BE(p);
      const kind = buf.toString("latin1", p + 4, p + 8);
      if (kind === "pHYs" && buf[p + 16] === 1)
        info.dpi = Math.round(buf.readUInt32BE(p + 8) / PPM_PER_DPI);
      if (kind === "IDAT") break;
      p += 12 + len;
    }
    return info;
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let dpi = null;
    let p = 2;
    while (p + 4 <= buf.length) {
      if (buf[p] !== 0xff) return null;
      const marker = buf[p + 1];
      const len = buf.readUInt16BE(p + 2);
      if (marker === 0xe0 && buf.toString("latin1", p + 4, p + 8) === "JFIF") {
        const units = buf[p + 11];
        const x = buf.readUInt16BE(p + 12);
        if (units === 1) dpi = x;
        if (units === 2) dpi = Math.round(x * 2.54);
      }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return {
          type: "jpeg",
          height: buf.readUInt16BE(p + 5),
          width: buf.readUInt16BE(p + 7),
          dpi,
        };
      p += 2 + len;
    }
  }
  return null;
}

/** A copy of a PNG with a pHYs (pixels per metre) chunk for the given dpi, replacing any existing one. */
export function setPngDpi(buf, dpi) {
  if (!PNG_SIG.every((b, i) => buf[i] === b)) throw new Error("not a PNG");
  const chunks = [];
  let p = 8;
  while (p + 12 <= buf.length) {
    const len = buf.readUInt32BE(p);
    const kind = buf.toString("latin1", p + 4, p + 8);
    if (kind !== "pHYs") chunks.push({ kind, raw: buf.subarray(p, p + 12 + len) });
    p += 12 + len;
  }
  const data = Buffer.alloc(9);
  const ppm = Math.round(dpi * PPM_PER_DPI);
  data.writeUInt32BE(ppm, 0);
  data.writeUInt32BE(ppm, 4);
  data[8] = 1;
  const body = Buffer.concat([Buffer.from("pHYs", "latin1"), data]);
  const chunk = Buffer.alloc(12 + 9);
  chunk.writeUInt32BE(9, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), 17);
  const out = [buf.subarray(0, 8)];
  for (const c of chunks) {
    out.push(c.raw);
    if (c.kind === "IHDR") out.push(chunk);
  }
  return Buffer.concat(out);
}

/** A copy of a JPEG with its JFIF density set to dpi (only when a JFIF header exists). */
export function setJpegDpi(buf, dpi) {
  const out = Buffer.from(buf);
  if (out[2] === 0xff && out[3] === 0xe0 && out.toString("latin1", 6, 10) === "JFIF") {
    out[13] = 1;
    out.writeUInt16BE(dpi, 14);
    out.writeUInt16BE(dpi, 16);
  }
  return out;
}

/** Findings for one output image against its target. Each finding is { level: "error"|"warn", text }. */
export function checkInfo(info, { target, minDpi, maxBytes, bytes }) {
  const found = [];
  if (!info) return [{ level: "error", text: "not a PNG or JPEG file" }];
  if (target) {
    if (info.width !== target.w || info.height !== target.h)
      found.push({
        level: "error",
        text: `size is ${info.width}x${info.height}, expected ${target.w}x${target.h}`,
      });
  }
  if (minDpi && (info.dpi ?? 0) < minDpi)
    found.push({
      level: "error",
      text: `density is ${info.dpi ?? "not set"} dpi, print needs ${minDpi}`,
    });
  if (maxBytes && bytes > maxBytes)
    found.push({
      level: "warn",
      text: `file is ${(bytes / 1048576).toFixed(1)} MB (web target is ${(maxBytes / 1048576).toFixed(0)} MB or less)`,
    });
  return found;
}

/** Warning when a user's source photo is too small for the size it will fill (width after cropping to the frame). */
export function checkSource(info, need) {
  if (!info) return { level: "error", text: "source is not a PNG or JPEG" };
  const ratio = info.width / need.w;
  if (ratio < 0.75)
    return {
      level: "warn",
      text: `source is ${info.width}px wide for a ${need.w}px frame; it would look soft. Ask for a larger photo.`,
    };
  if (ratio < 1)
    return {
      level: "warn",
      text: `source is ${info.width}px wide for ${need.w}px; slightly upscaled`,
    };
  return null;
}
