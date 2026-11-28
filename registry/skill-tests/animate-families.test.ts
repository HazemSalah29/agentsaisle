import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { skillFile } from "./load";

const root = path.dirname(path.dirname(skillFile("animate-reel", "SKILL.md")));
const hub = path.join(root, "animate-reel");
const FAMILIES = ["sketch", "paper", "ornament", "world", "atmosphere", "story"].map(
  (f) => `animate-${f}`,
);
const dir = (n: string) => path.join(root, n);
const files = (d: string, ext: string) =>
  existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(ext)) : [];
const size = (d: string): number =>
  readdirSync(d, { withFileTypes: true }).reduce(
    (n, e) =>
      n + (e.isDirectory() ? size(path.join(d, e.name)) : statSync(path.join(d, e.name)).size),
    0,
  );
const read = (p: string) => readFileSync(p, "utf8");

describe("reel look families", () => {
  it("every recipe has exactly one home, with its page, its working page and an index row", () => {
    const homes = new Map<string, string[]>();
    for (const n of [...FAMILIES, "animate-reel"]) {
      for (const f of files(path.join(dir(n), "references"), ".md")) {
        const m = /^style-(.+)\.md$/.exec(f);
        if (!m || m[1] === "index") continue;
        homes.set(m[1]!, [...(homes.get(m[1]!) ?? []), n]);
      }
    }
    expect(homes.size).toBe(64);
    for (const [slug, where] of homes) {
      expect(where, slug).toHaveLength(1);
      expect(existsSync(path.join(dir(where[0]!), "assets/styles", `${slug}.html`)), slug).toBe(
        true,
      );
    }
    // The only recipe the hub keeps is the one every Islamic-page reel uses.
    expect([...homes].filter(([, w]) => w[0] === "animate-reel").map(([s]) => s)).toEqual([
      "pen-stroke-calligraphy",
    ]);
  });

  it("every family index lists exactly the recipes in its folder, and every link resolves", () => {
    for (const n of FAMILIES) {
      const index = read(path.join(dir(n), "references/style-index.md"));
      const linked = [...index.matchAll(/\]\((style-[a-z0-9-]+\.md)/g)].map((m) => m[1]!);
      const present = files(path.join(dir(n), "references"), ".md").filter(
        (f) => f.startsWith("style-") && f !== "style-index.md",
      );
      expect([...new Set(linked)].sort(), n).toEqual(present.sort());
    }
  });

  it("no page links to a file that is not there, and no working page reaches outside its family", () => {
    for (const n of [...FAMILIES, "animate-reel"]) {
      const refs = path.join(dir(n), "references");
      for (const f of files(refs, ".md")) {
        if (n === "animate-reel" && f === "chain.md") continue; // links written from the skill root
        for (const m of read(path.join(refs, f)).matchAll(/\]\(([^)#\s]+\.md)/g)) {
          const t = m[1]!;
          if (/^https?:/.test(t)) continue;
          expect(existsSync(path.resolve(refs, t)), `${n}/${f} -> ${t}`).toBe(true);
        }
      }
    }
    for (const n of FAMILIES) {
      const pages = path.join(dir(n), "assets/styles");
      for (const f of files(pages, ".html")) {
        for (const m of read(path.join(pages, f)).matchAll(
          /(?:src=|from |url\()["']?(\.\.\/[^"')\s]+)/g,
        )) {
          expect(existsSync(path.resolve(pages, m[1]!)), `${n}/${f} -> ${m[1]}`).toBe(true);
        }
      }
    }
  });

  it("shared helpers are byte-identical copies of the hub's, and only story carries three.js", () => {
    const font = read(path.join(hub, "assets/ScheherazadeNew-Regular.ttf"));
    for (const n of FAMILIES)
      expect(read(path.join(dir(n), "assets/ScheherazadeNew-Regular.ttf")) === font, n).toBe(true);
    for (const f of ["camera.js", "motion.js"])
      expect(
        read(path.join(dir("animate-story"), "assets", f)) === read(path.join(hub, "assets", f)),
      ).toBe(true);
    for (const n of FAMILIES)
      expect(existsSync(path.join(dir(n), "assets/vendor")), n).toBe(n === "animate-story");
    expect(existsSync(path.join(hub, "assets/vendor"))).toBe(false);
  });

  it("every skill stays under the CLI's 20 MB archive limit", () => {
    for (const n of [...FAMILIES, "animate-reel"])
      expect(size(dir(n)), n).toBeLessThan(20 * 1024 * 1024);
  });

  it("families depend on the hub; the hub depends on its steps and the sound packs; support skills are internal", () => {
    const meta = (n: string) => read(path.join(dir(n), "skill.meta.yaml"));
    for (const n of FAMILIES) {
      expect(meta(n), n).toMatch(/depends_on:\n {2}- animate-reel\n/);
      expect(meta(n), n).not.toMatch(/internal:|part_of:/);
      expect(read(path.join(dir(n), "SKILL.md")), n).toMatch(/disable-model-invocation: true/);
    }
    const hubMeta = meta("animate-reel");
    for (const dep of [
      "topic",
      "story",
      "style",
      "storyboard",
      "build",
      "parable",
      "carousel",
      "sounds",
      "sfx-1",
      "sfx-2",
      "sfx-3",
      "sfx-4",
    ])
      expect(hubMeta, dep).toContain(`  - animate-reel-${dep}\n`);
    for (const n of readdirSync(root).filter((x) => x.startsWith("animate-reel")))
      expect(meta(n), n).toMatch(/internal: true/);
    for (const n of readdirSync(root).filter((x) => x.startsWith("animate-")))
      expect(meta(n), n).not.toMatch(/part_of:/);
  });
});
