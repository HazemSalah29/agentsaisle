import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { skillFile } from "./load";

const official = path.dirname(path.dirname(skillFile("video-core", "SKILL.md")));
const FORMATS = ["video-explainer", "video-kinetic", "video-reanimate", "video-showcase"];
const support = readdirSync(official).filter(
  (n) => /^video-[a-z]+$/.test(n) && !FORMATS.includes(n),
);
const fm = (name: string) =>
  /^---\n([\s\S]*?)\n---/.exec(readFileSync(path.join(official, name, "SKILL.md"), "utf8"))![1]!;
const text = (name: string, f: string) => readFileSync(skillFile(name, f), "utf8");
const meta = (name: string) => text(name, "skill.meta.yaml");

describe("the video skills", () => {
  it("has no router: four formats are commands and every support skill is Claude-only", () => {
    expect(readdirSync(official)).not.toContain("video");
    for (const f of FORMATS) {
      expect(fm(f), f).not.toMatch(/user-invocable: false|disable-model-invocation/);
      expect(meta(f), f).not.toMatch(/internal:|part_of:/);
    }
    for (const s of support) {
      expect(fm(s), s).toMatch(/^user-invocable: false$/m);
      expect(meta(s), s).toMatch(/internal: true/);
      expect(meta(s), s).not.toMatch(/part_of:/);
    }
  });

  it("each format depends on the support skills it names and nothing else", () => {
    const deps = (name: string) =>
      [...meta(name).matchAll(/^ {2}- (video-[a-z]+)$/gm)].map((m) => m[1]!).sort();
    const common = [
      "video-brand",
      "video-core",
      "video-music",
      "video-publish",
      "video-qa",
      "video-voice",
    ];
    expect(deps("video-explainer")).toEqual([...common, "video-explain", "video-write"].sort());
    expect(deps("video-kinetic")).toEqual(common);
    expect(deps("video-showcase")).toEqual([...common, "video-write"].sort());
    expect(deps("video-reanimate")).toEqual(["video-core", "video-qa"]);
  });

  it("no skill sends the user to the removed /video command", () => {
    for (const n of readdirSync(official).filter((x) => /^(video|animate)/.test(x))) {
      expect(fm(n), n).not.toMatch(/\/video\b(?!-)/);
      expect(text(n, "SKILL.md"), n).not.toMatch(/`\/video(?! ?-)[^`]*`/);
    }
  });

  it("keeps the gates for installs, rights and uploads in every format", () => {
    for (const f of FORMATS) {
      const skill = text(f, "SKILL.md");
      expect(skill, f).toMatch(/Never install anything yourself/);
      expect(skill, f).toMatch(/never read or ask for an API key/);
      expect(skill, f).toMatch(/[Nn]ever upload|nothing is ever uploaded/);
    }
  });

  it("holds every video to the craft page and its score card, kept in video-core", () => {
    const craft = text("video-core", "references/craft.md");
    for (const line of ["Hook", "Clarity", "Pace", "Variety", "Polish", "Payoff"])
      expect(craft).toContain(`| ${line}`);
    expect(text("video-explainer", "SKILL.md")).toMatch(/references\/craft\.md/);
  });

  it("never mentions the dropped engines or characters", () => {
    for (const f of FORMATS)
      expect(text(f, "SKILL.md"), f).not.toMatch(/video-kids|puppet|Higgsfield|HyperFrames/);
  });
});
