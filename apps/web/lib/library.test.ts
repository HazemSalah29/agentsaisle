import type { RegistryIndex, RegistrySkill } from "@agentsaisle/registry-schema";
import { describe, expect, it } from "vitest";
import { libraryOfPart, listedSkills, needsOf, partsOfLibrary, supportOwners } from "./library";

const sk = (name: string, o: Partial<RegistrySkill> = {}) => ({ name, ...o }) as RegistrySkill;
const index = {
  skills: [
    sk("video", { requires: ["video-b", "video-a"] }),
    sk("video-b", { partOf: "video" }),
    sk("video-a", { partOf: "video" }),
    sk("commit"),
  ],
} as unknown as RegistryIndex;

describe("libraries on the site", () => {
  it("lists a library once and hides its parts", () => {
    expect(listedSkills(index.skills).map((s) => s.name)).toEqual(["video", "commit"]);
  });
  it("finds the parts of a library in name order and the library of a part", () => {
    expect(partsOfLibrary(index, index.skills[0]!).map((s) => s.name)).toEqual([
      "video-a",
      "video-b",
    ]);
    expect(partsOfLibrary(index, index.skills[3]!)).toEqual([]);
    expect(libraryOfPart(index, index.skills[1]!)?.name).toBe("video");
    expect(libraryOfPart(index, index.skills[3]!)).toBeUndefined();
  });
  it("hides support skills and lists everything a skill needs, in name order", () => {
    const idx = {
      skills: [
        sk("sketch", { dependsOn: ["chain"] }),
        sk("chain", { dependsOn: ["sounds"], internal: true }),
        sk("sounds", { internal: true }),
      ],
    } as unknown as RegistryIndex;
    expect(listedSkills(idx.skills).map((s) => s.name)).toEqual(["sketch"]);
    expect(needsOf(idx, idx.skills[0]!).map((s) => s.name)).toEqual(["chain", "sounds"]);
    expect(needsOf(idx, idx.skills[2]!)).toEqual([]);
  });

  it("names the visible skills that bring a support skill", () => {
    const idx = {
      skills: [
        sk("video-kinetic", { dependsOn: ["video-core"] }),
        sk("video-explainer", { dependsOn: ["video-core"] }),
        sk("video-core", { internal: true }),
        sk("other"),
      ],
    } as unknown as RegistryIndex;
    expect(supportOwners(idx, idx.skills[2]!).map((s) => s.name)).toEqual([
      "video-explainer",
      "video-kinetic",
    ]);
    expect(supportOwners(idx, idx.skills[0]!)).toEqual([]);
  });
});
