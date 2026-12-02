import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { loadScript, skillFile } from "./load";

const SKILL = "image-business";

interface Check {
  level: string;
  text: string;
}
interface Lib {
  PRESETS: Record<string, { w: number; h: number; scale: number; dpi: number; group: string }>;
  resolvePresets(l: string): string[];
  parseSize(t: string): { w: number; h: number };
  validateBrand(b: unknown): string[];
  brandCss(b: unknown): string;
  contrast(a: string, b: string): number;
  onColor(bg: string): string;
  escapeHtml(s: string): string;
  fillTemplate(h: string, d: Record<string, string>, u?: (p: string) => string): string;
  requiredKeys(h: string): string[];
  readImageInfo(
    b: Buffer,
  ): { type: string; width: number; height: number; dpi: number | null } | null;
  setPngDpi(b: Buffer, dpi: number): Buffer;
  setJpegDpi(b: Buffer, dpi: number): Buffer;
  crc32(b: Buffer): number;
  checkInfo(i: unknown, o: Record<string, unknown>): Check[];
  checkSource(i: unknown, n: { w: number; h: number }): Check | null;
}
const lib = () => loadScript<Lib>(SKILL, "scripts/_lib.mjs");

const goodBrand = {
  name: "Acme",
  colors: { primary: "#1f5a45", background: "#f6f1e7", text: "#1d1a16" },
};

describe("presets and sizes", () => {
  it("expands groups and rejects unknown names", async () => {
    const { resolvePresets, PRESETS } = await lib();
    expect(resolvePresets("print")).toEqual(["print-a4", "print-a5", "print-letter", "print-card"]);
    expect(resolvePresets("web-1x, web-1x")).toEqual(["web-1x"]);
    expect(() => resolvePresets("nope")).toThrow(/unknown preset/);
    for (const p of Object.values(PRESETS)) {
      expect(Number.isInteger(p.w / p.scale)).toBe(true);
      expect(Number.isInteger(p.h / p.scale)).toBe(true);
    }
  });
  it("print presets are 300 dpi and A4 is 2480x3508", async () => {
    const { PRESETS } = await lib();
    expect(PRESETS["print-a4"]).toMatchObject({ w: 2480, h: 3508, dpi: 300 });
    expect(PRESETS["social-square"]).toMatchObject({ w: 1080, h: 1080 });
  });
  it("parses WxH", async () => {
    const { parseSize } = await lib();
    expect(parseSize("1500x500")).toEqual({ w: 1500, h: 500 });
    expect(() => parseSize("big")).toThrow();
  });
});

describe("brand", () => {
  it("accepts a readable brand and writes CSS variables", async () => {
    const { validateBrand, brandCss } = await lib();
    expect(validateBrand(goodBrand)).toEqual([]);
    const css = brandCss(goodBrand);
    expect(css).toContain("--brand-primary:#1f5a45");
    expect(css).toContain("--on-primary:#ffffff");
  });
  it("rejects bad colours, low contrast and unsafe fonts", async () => {
    const { validateBrand } = await lib();
    expect(
      validateBrand({ ...goodBrand, colors: { ...goodBrand.colors, primary: "green" } }),
    ).toEqual(expect.arrayContaining([expect.stringContaining("colors.primary")]));
    expect(
      validateBrand({
        ...goodBrand,
        colors: { ...goodBrand.colors, text: "#cccccc", background: "#ffffff" },
      }).join(),
    ).toContain("needs 4.5:1");
    expect(
      validateBrand({ ...goodBrand, fonts: { body: "x; } body { background:url(//evil)" } }).join(),
    ).toContain("plain font-family");
  });
  it("picks white or near-black text by contrast", async () => {
    const { onColor, contrast } = await lib();
    expect(onColor("#000000")).toBe("#ffffff");
    expect(onColor("#ffffff")).toBe("#111111");
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });
});

describe("templates", () => {
  it("escapes values, keeps optional blocks only when filled, and converts image paths", async () => {
    const { fillTemplate, escapeHtml, requiredKeys } = await lib();
    expect(escapeHtml(`<b>"x"&</b>`)).not.toMatch(/[<>"]/);
    const html = `<h1>{{t}}</h1>[[sub]]<p>{{sub}}</p>[[/sub]][[picImage]]<img src="{{picImage}}">[[/picImage]]`;
    expect(fillTemplate(html, { t: "<script>" }, (p) => `file://${p}`)).toBe(
      "<h1>&#60;script&#62;</h1>",
    );
    expect(
      fillTemplate(html, { t: "A", sub: "B", picImage: "a.png" }, (p) => `file:///${p}`),
    ).toContain('src="file:///a.png"');
    expect(requiredKeys(html)).toEqual(["t"]);
  });
  it("every template's required keys are documented and every template exists", () => {
    const doc = readFileSync(skillFile(SKILL, "references/templates.md"), "utf8");
    for (const t of [
      "product-shot",
      "headshot",
      "social-post",
      "banner",
      "ad",
      "hero",
      "brand-scene",
      "device-mockup",
    ]) {
      const file = skillFile(SKILL, `assets/templates/${t}.html`);
      expect(existsSync(file)).toBe(true);
      expect(doc).toContain(t);
      const html = readFileSync(file, "utf8");
      expect(html).not.toMatch(/<script|https?:\/\//i); // no scripts, nothing fetched
      const stripped = html.replace(/\[\[(\w+)\]\]([\s\S]*?)\[\[\/\1\]\]/g, "");
      for (const k of new Set([...stripped.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!))) {
        if (["brandName", "focus", "scene", "lang", "dir", "layout"].includes(k)) continue;
        expect(doc, `${t} key ${k}`).toContain(k);
      }
    }
  });
});

describe("image headers", () => {
  it("writes and reads PNG dpi without touching the pixels", async () => {
    const { setPngDpi, readImageInfo, crc32 } = await lib();
    const png = minimalPng(crc32);
    expect(readImageInfo(png)).toMatchObject({ type: "png", width: 4, height: 3, dpi: null });
    const tagged = setPngDpi(png, 300);
    expect(readImageInfo(tagged)).toMatchObject({ width: 4, height: 3, dpi: 300 });
    expect(readImageInfo(setPngDpi(tagged, 144))?.dpi).toBe(144); // replaces, never duplicates
    expect(tagged.length).toBe(png.length + 21);
  });
  it("reads JPEG size and JFIF density, and sets it", async () => {
    const { readImageInfo, setJpegDpi } = await lib();
    const jpg = minimalJpeg();
    expect(readImageInfo(jpg)).toMatchObject({ type: "jpeg", width: 640, height: 480, dpi: 72 });
    expect(readImageInfo(setJpegDpi(jpg, 300))?.dpi).toBe(300);
  });
  it("returns null for other files", async () => {
    const { readImageInfo } = await lib();
    expect(readImageInfo(Buffer.from("GIF89a....................."))).toBeNull();
  });
});

describe("checks", () => {
  it("flags wrong size, low dpi and big web files", async () => {
    const { checkInfo } = await lib();
    const info = { type: "png", width: 1000, height: 1000, dpi: 72 };
    const found = checkInfo(info, {
      target: { w: 1080, h: 1080 },
      minDpi: 300,
      maxBytes: 100,
      bytes: 200,
    });
    expect(found.map((f) => f.level)).toEqual(["error", "error", "warn"]);
    expect(
      checkInfo(
        { ...info, width: 1080, height: 1080, dpi: 300 },
        { target: { w: 1080, h: 1080 }, minDpi: 300 },
      ),
    ).toEqual([]);
    expect(checkInfo(null, {})[0]?.level).toBe("error");
  });
  it("warns when a source photo is too small for its frame", async () => {
    const { checkSource } = await lib();
    const info = (width: number) => ({ type: "jpeg", width, height: 100, dpi: null });
    expect(checkSource(info(2500), { w: 2480, h: 3508 })).toBeNull();
    expect(checkSource(info(2000), { w: 2480, h: 3508 })?.text).toContain("slightly upscaled");
    expect(checkSource(info(1000), { w: 2480, h: 3508 })?.text).toContain("soft");
  });
});

describe("scripts as processes", () => {
  it("brand.mjs init writes a file and check passes; bad colours exit 1", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "image-business-"));
    const run = (...a: string[]) =>
      spawnSync("node", [skillFile(SKILL, "scripts/brand.mjs"), ...a], {
        cwd: dir,
        encoding: "utf8",
      });
    expect(run("init", "--name", "Acme", "--primary", "#1f5a45").status).toBe(0);
    expect(run("check").stdout).toContain("valid");
    expect(
      run("init", "--name", "Acme", "--primary", "#1f5a45", "--force", "--text", "#dddddd").status,
    ).toBe(1);
  });
  it("runs when reached through a symlinked folder (regression)", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "image-business-link-"));
    const link = path.join(dir, "skill");
    symlinkSync(skillFile(SKILL, "scripts"), link);
    const r = spawnSync("node", [path.join(link, "check-image.mjs")], { encoding: "utf8" });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("usage");
  });
  it("check-image.mjs reports a size mismatch on a real file", async () => {
    const { crc32, setPngDpi } = await lib();
    const dir = mkdtempSync(path.join(os.tmpdir(), "image-business-chk-"));
    const file = path.join(dir, "a.png");
    writeFileSync(file, setPngDpi(minimalPng(crc32), 300));
    const r = spawnSync(
      "node",
      [skillFile(SKILL, "scripts/check-image.mjs"), file, "--target", "4x3"],
      {
        encoding: "utf8",
      },
    );
    expect(r.stdout).toContain("warn"); // no alt file, but the size is right
    expect(r.status).toBe(0);
    const bad = spawnSync(
      "node",
      [skillFile(SKILL, "scripts/check-image.mjs"), file, "--target", "8x6"],
      {
        encoding: "utf8",
      },
    );
    expect(bad.status).toBe(1);
  });
});

/** A valid 4x3 8-bit grey PNG (one IDAT with a zlib stream of zeros). */
function minimalPng(crc32: (b: Buffer) => number): Buffer {
  const chunk = (kind: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(kind, "latin1"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(4, 0);
  ihdr.writeUInt32BE(3, 4);
  ihdr[8] = 8;
  ihdr[9] = 0;
  const raw = Buffer.alloc(3 * (1 + 4));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** SOI + JFIF APP0 (72 dpi) + SOF0 (640x480), enough for the header reader. */
function minimalJpeg(): Buffer {
  const app0 = Buffer.from([
    0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, 0, 72, 0, 72, 0, 0,
  ]);
  const sof = Buffer.from([
    0xff,
    0xc0,
    0,
    11,
    8,
    480 >> 8,
    480 & 255,
    640 >> 8,
    640 & 255,
    1,
    1,
    0x11,
    0,
  ]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}
