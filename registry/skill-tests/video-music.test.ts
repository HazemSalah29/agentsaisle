import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadScript, skillFile } from "./load";

type Score = {
  RATE: number;
  MOOD_NAMES: string[];
  compose: (o: Record<string, unknown>) => Int16Array;
  plan: (o: Record<string, unknown>) => {
    bars: number;
    chords: number[];
    sections: { start: number; end: number; energy: number }[];
    total: number;
  };
  arcSections: (s: number[]) => { seconds: number; energy: number }[];
  peakDb: (s: Int16Array) => number;
  hash: (s: Int16Array) => string;
  wav: (s: Int16Array) => Buffer;
};
type Compose = {
  run: (argv: string[], cwd?: string) => { code: number; text: string };
  parseSections: (t: string) => (number | { seconds: number; energy: number })[];
};
type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const score = () => loadScript<Score>("video-music", "assets/score.mjs");
const cli = () => loadScript<Compose>("video-music", "scripts/compose.mjs");
const tmp = () => mkdtempSync(path.join(os.tmpdir(), "video-music-"));
const rms = (s: Int16Array, from: number, to: number) => {
  let a = 0;
  for (let i = from; i < to; i++) a += (s[i]! / 32768) ** 2;
  return Math.sqrt(a / (to - from));
};

describe("the composer", () => {
  it("is deterministic: the same options give the same bytes, another seed does not", async () => {
    const { compose, hash } = await score();
    const o = { mood: "warm", sections: [3, 3], seed: 5 };
    expect(hash(compose(o))).toBe(hash(compose({ ...o })));
    expect(hash(compose({ ...o, seed: 6 }))).not.toBe(hash(compose(o)));
  });

  it("is exactly as long as the sections, and peaks at about -6 dBFS", async () => {
    const { compose, RATE, peakDb } = await score();
    const s = compose({ mood: "calm", sections: [{ seconds: 4, energy: 0.5 }, 3.5] });
    expect(s.length).toBe(Math.round(7.5 * RATE));
    expect(peakDb(s)).toBeGreaterThan(-6.2);
    expect(peakDb(s)).toBeLessThan(-5.8);
  });

  it("every mood renders sound, and the moods differ from each other", async () => {
    const { compose, hash, MOOD_NAMES } = await score();
    const seen = new Set<string>();
    for (const mood of MOOD_NAMES) {
      const s = compose({ mood, seconds: 5 });
      expect(rms(s, 0, s.length)).toBeGreaterThan(0.005);
      seen.add(hash(s));
    }
    expect(seen.size).toBe(MOOD_NAMES.length);
  });

  it("follows the section energy: a loud section is louder than a quiet one, in either order", async () => {
    const { compose, RATE } = await score();
    const a = compose({
      mood: "epic",
      sections: [
        { seconds: 8, energy: 0.1 },
        { seconds: 8, energy: 0.95 },
      ],
    });
    const b = compose({
      mood: "epic",
      sections: [
        { seconds: 8, energy: 0.95 },
        { seconds: 8, energy: 0.1 },
      ],
    });
    const h = 8 * RATE;
    expect(rms(a, h + RATE, h * 2 - RATE)).toBeGreaterThan(rms(a, RATE, h - RATE) * 1.3);
    expect(rms(b, RATE, h - RATE)).toBeGreaterThan(rms(b, h + RATE, h * 2 - RATE) * 1.3);
  });

  it("starts and ends softly (no click)", async () => {
    const { compose } = await score();
    const s = compose({ mood: "bright", seconds: 6 });
    expect(Math.abs(s[0]!)).toBeLessThan(40);
    expect(Math.abs(s[s.length - 1]!)).toBeLessThan(40);
  });

  it("plans one chord per bar and sections that add up to the length", async () => {
    const { plan } = await score();
    const p = plan({ mood: "calm", sections: [10, 12.5], bpm: 80 });
    expect(p.total).toBe(22.5);
    expect(p.bars).toBe(Math.ceil(22.5 / 3));
    expect(p.chords).toHaveLength(p.bars);
    expect(p.sections.map((s) => [s.start, s.end])).toEqual([
      [0, 10],
      [10, 22.5],
    ]);
  });

  it("gives scenes an energy arc: quiet first, biggest near 70%, easier at the end", async () => {
    const { arcSections } = await score();
    const a = arcSections([4, 4, 4, 4, 4, 4]).map((x) => x.energy);
    expect(a[0]!).toBeLessThan(0.4);
    const top = a.reduce((m, e, i) => (e > a[m]! ? i : m), 0);
    expect(top).toBe(3);
    expect(a[5]!).toBeLessThan(a[3]!);
    expect(arcSections([5])[0]!.energy).toBeGreaterThan(0);
  });

  it("rejects bad options with a message that names them", async () => {
    const { compose } = await score();
    expect(() => compose({ mood: "sad", seconds: 5 })).toThrow(/mood/);
    expect(() => compose({ key: "H", seconds: 5 })).toThrow(/key/);
    expect(() => compose({ bpm: 10, seconds: 5 })).toThrow(/bpm/);
    expect(() => compose({ seconds: 0 })).toThrow(/seconds/);
    expect(() => compose({ seconds: 301 })).toThrow(/seconds/);
    expect(() => compose({ sections: [{ seconds: 5, energy: 2 }] })).toThrow(/energy/);
    expect(() => compose({ sections: [] })).toThrow(/sections/);
    expect(() => compose({ seconds: 5, seed: -1 })).toThrow(/seed/);
  });

  it("writes a valid mono 16-bit 48 kHz WAV", async () => {
    const { compose, wav, RATE } = await score();
    const s = compose({ seconds: 2 });
    const b = wav(s);
    expect(b.toString("ascii", 0, 4)).toBe("RIFF");
    expect(b.toString("ascii", 8, 12)).toBe("WAVE");
    expect(b.readUInt16LE(22)).toBe(1);
    expect(b.readUInt32LE(24)).toBe(RATE);
    expect(b.readUInt16LE(34)).toBe(16);
    expect(b.readUInt32LE(40)).toBe(s.length * 2);
    expect(b.length).toBe(44 + s.length * 2);
  });
});

describe("compose.mjs", () => {
  it("parses --sections", async () => {
    const { parseSections } = await cli();
    expect(parseSections("6,10:0.9")).toEqual([6, { seconds: 10, energy: 0.9 }]);
    expect(() => parseSections("6,x")).toThrow(/sections/);
    expect(() => parseSections("6:")).toThrow(/energy/);
  });

  it("--check prints length, peak and a fingerprint and writes nothing", async () => {
    const { run } = await cli();
    const dir = tmp();
    const r = run(["--mood", "warm", "--arc", "3,3", "--check"], dir);
    expect(r.code).toBe(0);
    expect(r.text).toMatch(/length 6\.00 s, peak -6\.0 dBFS, fingerprint [0-9a-f]{8}/);
    expect(existsSync(path.join(dir, "score.wav"))).toBe(false);
  });

  it("writes the file with --out, and refuses to replace it without --force", async () => {
    const { run } = await cli();
    const dir = tmp();
    const args = ["--mood", "calm", "--seconds", "3", "--out", "score.wav"];
    expect(run(args, dir).code).toBe(0);
    const first = readFileSync(path.join(dir, "score.wav"));
    expect(first.length).toBe(44 + 3 * 48000 * 2);
    const again = run(args, dir);
    expect(again.code).toBe(2);
    expect(again.text).toMatch(/--force/);
    expect(run([...args, "--force"], dir).code).toBe(0);
    expect(readFileSync(path.join(dir, "score.wav")).equals(first)).toBe(true);
  });

  it("usage errors exit 2 and print the usage", async () => {
    const { run } = await cli();
    const dir = tmp();
    for (const argv of [
      [],
      ["--seconds", "5"],
      ["--seconds", "5", "--check", "--mood", "nope"],
      ["--seconds", "5", "--out", "x.mp3"],
      ["--sections", "5", "--arc", "5", "--check"],
      ["--arc", "5:0.5", "--check"],
      ["--bogus"],
    ]) {
      const r = run(argv, dir);
      expect(r.code, argv.join(" ")).toBe(2);
    }
    expect(run(["--moods"], dir).text).toMatch(/epic/);
  });

  it("runs when started through a symlinked folder", () => {
    const base = tmp();
    const link = path.join(base, "linked");
    symlinkSync(skillFile("video-music", ""), link);
    const r = spawnSync(
      "node",
      [path.join(link, "scripts/compose.mjs"), "--seconds", "2", "--check"],
      { encoding: "utf8" },
    );
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/fingerprint/);
  });

  it("exits 2 when run with no arguments", () => {
    const r = spawnSync("node", [skillFile("video-music", "scripts/compose.mjs")], {
      encoding: "utf8",
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/Usage/);
  });
});

describe("video-music is wired into the video formats", () => {
  it("video-core runs a byte-identical copy of the composer", () => {
    const a = readFileSync(skillFile("video-music", "assets/score.mjs"), "utf8");
    const b = readFileSync(skillFile("video-core", "assets/film/score.mjs"), "utf8");
    expect(b).toBe(a);
  });

  it("the schema accepts style.music score with a mood and key, and rejects an unknown mood", async () => {
    const { validate } = await loadScript<{
      validate: (schema: Loose, value: unknown) => { path?: string; message: string }[];
    }>("video-core", "scripts/schema-check.mjs");
    const schema = JSON.parse(
      readFileSync(skillFile("video-core", "assets/video.schema.json"), "utf8"),
    );
    const video = (style: Loose): Loose => ({
      version: 1,
      meta: { title: "Demo", type: "explainer", format: "reel-9x16", fps: 30, lang: "en" },
      scenes: [
        { id: "s1", kind: "title", durationFrom: "fixed", seconds: 2, props: { text: "x" } },
      ],
      style,
    });
    const errs = (style: Loose) => JSON.stringify(validate(schema, video(style)));
    expect(errs({ music: "score", mood: "epic", key: "F#", bpm: 90 })).toBe("[]");
    expect(errs({ music: "score", mood: "sad" })).not.toBe("[]");
    expect(errs({ music: "score", key: "H" })).not.toBe("[]");
    expect(errs({ music: "jazz" })).not.toBe("[]");
  });

  it("the credits say the score is original", async () => {
    const { buildCredits } = await loadScript<{
      buildCredits: (v: Loose) => { credits: { sound: string[] } };
    }>("video-core", "scripts/credits.mjs");
    const v = {
      version: 1,
      meta: { title: "Demo", type: "explainer", format: "reel-9x16", fps: 30, lang: "en" },
      scenes: [
        { id: "s1", kind: "title", durationFrom: "fixed", seconds: 2, props: { text: "x" } },
      ],
      style: { music: "score" },
    };
    expect(buildCredits(v).credits.sound.join("\n")).toMatch(
      /original score composed by video-music/,
    );
    expect(buildCredits({ ...v, style: { music: "none" } }).credits.sound.join("\n")).not.toMatch(
      /Music/,
    );
  });

  it.each(["video-explainer", "video-kinetic", "video-showcase"])(
    "%s asks the sound question once and depends on video-music",
    (skill) => {
      const md = readFileSync(skillFile(skill, "SKILL.md"), "utf8");
      expect(md).toMatch(/Sound: ask once per project/);
      expect(md).toMatch(/niche: islamic/);
      expect(md.split("\n").length).toBeLessThanOrEqual(150);
      expect(readFileSync(skillFile(skill, "skill.meta.yaml"), "utf8")).toMatch(/- video-music/);
    },
  );

  it("the choice rule lists five options and withholds music on Islamic pages", () => {
    const md = readFileSync(skillFile("video-music", "references/choice.md"), "utf8");
    for (const n of [1, 2, 3, 4, 5]) expect(md).toMatch(new RegExp(`\\| ${n}\\s+\\|`));
    expect(md).toMatch(/niche: islamic/);
    expect(md).toMatch(/withheld/);
  });
});

describe("video-music is wired into the reels", () => {
  it("animate-reel depends on it, asks about sound, and keeps music off Islamic pages", () => {
    expect(readFileSync(skillFile("animate-reel", "skill.meta.yaml"), "utf8")).toMatch(
      /- video-music/,
    );
    const chain = readFileSync(skillFile("animate-reel", "references/chain.md"), "utf8");
    expect(chain).toMatch(/\*\*Sound\*\*/);
    expect(chain).toMatch(/niche: islamic/);
    expect(chain).toMatch(/music: none/);
    const brand = readFileSync(
      skillFile("animate-reel", "assets/studio/00 - notes/context/declared/brand.md"),
      "utf8",
    );
    expect(brand).toMatch(/^music: /m);
    expect(readFileSync(skillFile("animate-reel-build", "SKILL.md"), "utf8")).toMatch(
      /compose\.mjs/,
    );
  });

  it("mix.py lays score.wav as a ducked layer and keeps the calm bed off when there is one", () => {
    const py = readFileSync(skillFile("animate-reel", "scripts/mix.py"), "utf8");
    expect(py).toMatch(/score\.wav/);
    expect(py).toMatch(/SCORE_LUFS/);
    expect(py).toMatch(/\[\['none'\]\] if has_score/);
  });

  it("the composer never touches the network or the shell", () => {
    for (const f of ["assets/score.mjs", "scripts/compose.mjs"]) {
      const src = readFileSync(skillFile("video-music", f), "utf8");
      expect(src).not.toMatch(/child_process|fetch\(|https?:\/\/|node:net|node:http/);
    }
  });
});
