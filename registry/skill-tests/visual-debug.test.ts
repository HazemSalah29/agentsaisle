import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadScript, skillFile } from "./load";

interface Scan {
  tweakpaneMajor(pkg: unknown): number | null;
  detectFramework(pkg: unknown): string;
  findTunables(t: string): Array<{ name: string; value: number; line: number }>;
  hasGuard(t: string): boolean;
  scan(root: string): {
    major: number | null;
    framework: string;
    tunables: Array<{ file: string; name: string }>;
    panel: boolean;
    guard: boolean;
  };
  format(r: unknown, max?: number): string;
}
const load = () => loadScript<Scan>("visual-debug", "scripts/scan.mjs");

describe("visual-debug scan", () => {
  it("reads the Tweakpane major version", async () => {
    const s = await load();
    expect(s.tweakpaneMajor({ devDependencies: { tweakpane: "^4.0.3" } })).toBe(4);
    expect(s.tweakpaneMajor({ dependencies: { tweakpane: "3.1.10" } })).toBe(3);
    expect(s.tweakpaneMajor({ dependencies: {} })).toBeNull();
  });

  it("detects the framework", async () => {
    const s = await load();
    expect(s.detectFramework({ dependencies: { next: "15", react: "19" } })).toBe("next");
    expect(s.detectFramework({})).toBe("plain");
  });

  it("finds constants only in visual code", async () => {
    const s = await load();
    const visual =
      "const SPEED = 2.5;\nconst PORT = 80;\nrequestAnimationFrame(loop);\nconst title = 'x';";
    expect(s.findTunables(visual).map((t) => t.name)).toEqual(["SPEED"]);
    expect(s.findTunables("const SPEED = 2.5;")).toEqual([]);
  });

  it("recognises dev-only guards", async () => {
    const s = await load();
    expect(s.hasGuard("if (import.meta.env.DEV) {}")).toBe(true);
    expect(s.hasGuard('if (process.env.NODE_ENV !== "production") {}')).toBe(true);
    expect(s.hasGuard("new Pane()")).toBe(false);
  });

  it("scans a project folder and caps the output", async () => {
    const s = await load();
    const dir = await mkdtemp(path.join(os.tmpdir(), "vd-"));
    await mkdir(path.join(dir, "src"));
    await mkdir(path.join(dir, "node_modules"));
    await writeFile(
      path.join(dir, "package.json"),
      JSON.stringify({ devDependencies: { tweakpane: "^4.0.0" } }),
    );
    const many = Array.from({ length: 80 }, (_, i) => `const K${i} = ${i};`).join("\n");
    await writeFile(path.join(dir, "src", "scene.ts"), `requestAnimationFrame(f);\n${many}\n`);
    await writeFile(
      path.join(dir, "node_modules", "x.js"),
      "requestAnimationFrame(f);\nconst IGN = 1;",
    );
    const r = s.scan(dir);
    expect(r.major).toBe(4);
    expect(r.tunables).toHaveLength(80);
    expect(r.tunables.every((t) => t.file === "src/scene.ts")).toBe(true);
    expect(s.format(r).split("\n").length).toBeLessThanOrEqual(40);
  });

  it("runs through a symlinked folder", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vd-"));
    await writeFile(path.join(dir, "package.json"), "{}");
    const link = path.join(dir, "linked.mjs");
    await symlink(skillFile("visual-debug", "scripts/scan.mjs"), link);
    const out = spawnSync(process.execPath, [link, dir], { encoding: "utf8" });
    expect(out.stdout).toContain("Tweakpane: none");
  });
});

interface Check {
  parseArgs(a: string[]): { url: string; widths: number[]; sitemap: boolean; max: number };
  isLocalUrl(u: string): boolean;
  routesFromSitemap(x: string): string[];
  findings(
    route: string,
    w: number,
    r: {
      scrollWidth: number;
      width: number;
      past: string[];
      pastCount: number;
      images: string[];
      noH1: boolean;
    },
    errors: string[],
  ): string[];
  format(l: string[], pages: number, max?: number): string;
  run(o: unknown): Promise<{ code: number; text: string }>;
}
const loadCheck = () => loadScript<Check>("visual-debug", "scripts/check-page.mjs");
const clean = { scrollWidth: 390, width: 390, past: [], pastCount: 0, images: [], noH1: false };

describe("visual-debug check-page", () => {
  it("only allows localhost", async () => {
    const c = await loadCheck();
    expect(c.isLocalUrl("http://localhost:3000")).toBe(true);
    expect(c.isLocalUrl("http://127.0.0.1:8080/x")).toBe(true);
    expect(c.isLocalUrl("https://example.com")).toBe(false);
    expect(c.isLocalUrl("http://localhost.example.com")).toBe(false);
    expect(c.isLocalUrl("file:///etc/passwd")).toBe(false);
    expect(c.isLocalUrl("nonsense")).toBe(false);
  });

  it("parses arguments and rejects absurd widths", async () => {
    const c = await loadCheck();
    const a = c.parseArgs([
      "--url",
      "http://localhost:4000/",
      "--widths",
      "320,99999,x,1024",
      "--sitemap",
    ]);
    expect(a.url).toBe("http://localhost:4000");
    expect(a.widths).toEqual([320, 1024]);
    expect(a.sitemap).toBe(true);
    expect(c.parseArgs([]).widths).toEqual([1440, 390]);
  });

  it("moves sitemap paths onto the local server", async () => {
    const c = await loadCheck();
    const xml =
      "<urlset><url><loc>https://site.example/</loc></url><url><loc>https://site.example/a/b</loc></url><url><loc>https://site.example/a/b</loc></url></urlset>";
    expect(c.routesFromSitemap(xml)).toEqual(["/", "/a/b"]);
  });

  it("turns an inspection into findings", async () => {
    const c = await loadCheck();
    expect(c.findings("/", 390, clean, [])).toEqual([]);
    const bad = {
      ...clean,
      scrollWidth: 500,
      past: ["div.card (right 500)"],
      pastCount: 2,
      images: ["x.png"],
      noH1: true,
    };
    const f = c.findings("/p", 390, bad, ["http 404 /y"]);
    expect(f).toHaveLength(4);
    expect(f[0]).toContain("horizontal scroll");
    expect(f.join("\n")).toContain("broken image x.png");
  });

  it("caps the report", async () => {
    const c = await loadCheck();
    const many = Array.from({ length: 200 }, (_, i) => `/p${i} @390: no h1`);
    expect(c.format(many, 400, 40).split("\n")).toHaveLength(40);
    expect(c.format([], 2)).toContain("no visual bugs found");
  });

  it("refuses a remote URL without opening a browser", async () => {
    const c = await loadCheck();
    const r = await c.run({
      url: "https://example.com",
      cwd: os.tmpdir(),
      widths: [390],
      ignore: /x/,
      max: 40,
    });
    expect(r.code).toBe(2);
  });
});

// Real browser run against a throwaway local page. Skipped when Playwright or Chrome is missing, or in CI.
describe("visual-debug check-page in a browser", () => {
  it("finds overflow and a missing h1 on a bad page and passes a good one", async () => {
    const webDir = path.resolve(__dirname, "..", "..", "apps", "web");
    let ok = !process.env.CI;
    if (ok) {
      try {
        const { createRequire } = await import("node:module");
        const pw = createRequire(path.join(webDir, "package.json"))("@playwright/test");
        const b = await pw.chromium.launch();
        await b.close();
      } catch {
        ok = false;
      }
    }
    if (!ok) return;
    const http = await import("node:http");
    const server = http.createServer((req, res) => {
      res.setHeader("content-type", "text/html");
      res.end(
        req.url === "/bad"
          ? '<body><div style="width:900px;height:20px;background:red"></div><img src="/missing.png" alt=""></body>'
          : "<body><h1>Fine</h1><p>ok</p></body>",
      );
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    try {
      const c = await loadCheck();
      const base = {
        url: `http://127.0.0.1:${port}`,
        cwd: webDir,
        widths: [390],
        ignore: /favicon/,
        max: 40,
        sitemap: false,
      };
      const bad = await c.run({ ...base, routes: ["/bad"] });
      expect(bad.code).toBe(1);
      expect(bad.text).toContain("horizontal scroll");
      expect(bad.text).toContain("no h1");
      const good = await c.run({ ...base, routes: ["/good"] });
      expect(good.text).toContain("no visual bugs found");
      expect(good.code).toBe(0);
    } finally {
      server.close();
    }
  }, 60000);
});
