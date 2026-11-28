import type { RegistryIndex } from "@agentsaisle/registry-schema";
import { describe, expect, it } from "vitest";
import { expandLibraries, libraryOf, needsOf, partsOf, planRemoval } from "./library.js";

const index = {
  skills: [
    { name: "video", requires: ["video-a", "video-b"] },
    { name: "video-a", partOf: "video" },
    { name: "video-b", partOf: "video" },
    { name: "plain" },
  ],
} as unknown as RegistryIndex;

describe("libraries", () => {
  it("puts the parts before the library and says what the library needs", () => {
    expect(expandLibraries(["video"], index)).toEqual([
      { input: "video-a", needs: [] },
      { input: "video-b", needs: [] },
      { input: "video", needs: ["video-a", "video-b"] },
    ]);
  });
  it("keeps other inputs in order, installs nothing twice and leaves GitHub specs alone", () => {
    const steps = expandLibraries(["plain", "video-a", "video", "o/r/path", "plain"], index);
    expect(steps.map((s) => s.input)).toEqual(["plain", "video-a", "video-b", "video", "o/r/path"]);
  });
  it("finds a library from name@version and ignores unknown or direct installs", () => {
    expect(libraryOf(index, "video@1.2.3")?.name).toBe("video");
    expect(libraryOf(index, "plain")).toBeUndefined();
    expect(libraryOf(index, "nope")).toBeUndefined();
    expect(libraryOf(index, "owner/repo")).toBeUndefined();
    expect(partsOf(index, "video")).toEqual(["video-a", "video-b"]);
    expect(partsOf(undefined, "video")).toEqual([]);
  });

  it("puts shared dependencies first, all the way down, and names each one once", () => {
    const deps = {
      skills: [
        { name: "sketch", dependsOn: ["chain"] },
        { name: "paper", dependsOn: ["chain"] },
        { name: "chain", dependsOn: ["sounds", "steps"] },
        { name: "sounds" },
        { name: "steps" },
      ],
    } as unknown as RegistryIndex;
    expect(expandLibraries(["sketch", "paper"], deps)).toEqual([
      { input: "sounds", needs: [], via: "chain" },
      { input: "steps", needs: [], via: "chain" },
      { input: "chain", needs: ["sounds", "steps"], via: "sketch" },
      { input: "sketch", needs: ["chain"] },
      { input: "paper", needs: ["chain"] },
    ]);
  });
  it("does not loop on a cycle in an old registry", () => {
    const loop = {
      skills: [
        { name: "a", dependsOn: ["b"] },
        { name: "b", dependsOn: ["a"] },
      ],
    } as unknown as RegistryIndex;
    expect(expandLibraries(["a"], loop).map((s) => s.input)).toEqual(["b", "a"]);
  });
  it("lists everything a skill needs, needed things first", () => {
    const deps = {
      skills: [
        { name: "sketch", dependsOn: ["chain"] },
        { name: "chain", dependsOn: ["sounds"], requires: ["steps"] },
        { name: "sounds" },
        { name: "steps", partOf: "chain" },
      ],
    } as unknown as RegistryIndex;
    expect(needsOf(deps, "sketch")).toEqual(["sounds", "steps", "chain"]);
    expect(needsOf(deps, "sounds")).toEqual([]);
    expect(needsOf(undefined, "sketch")).toEqual([]);
    expect(needsOf(deps, "ghost")).toEqual([]);
  });

  describe("planRemoval", () => {
    const idx = {
      skills: [
        { name: "sketch", dependsOn: ["kit"] },
        { name: "paper", dependsOn: ["kit"] },
        { name: "kit", dependsOn: ["sounds", "steps"], internal: true },
        { name: "sounds", internal: true },
        { name: "steps", internal: true },
        { name: "tool", dependsOn: ["sketch"] },
        { name: "lib", requires: ["part"] },
        { name: "part", partOf: "lib" },
      ],
    } as unknown as RegistryIndex;
    const all = ["sketch", "paper", "kit", "sounds", "steps", "tool", "lib", "part"];

    it("takes the skill and the support skills it brought", () => {
      const plan = planRemoval(idx, ["sketch", "kit", "sounds", "steps"], "sketch");
      expect([...plan.remove].sort()).toEqual(["kit", "sketch", "sounds", "steps"]);
      expect(plan.remove[plan.remove.length - 1]).toBe("sketch");
      expect(plan.kept).toEqual([]);
    });
    it("keeps what another installed skill still needs, and says which", () => {
      const plan = planRemoval(idx, ["sketch", "paper", "kit", "sounds", "steps"], "sketch");
      expect(plan.remove).toEqual(["sketch"]);
      expect(plan.kept.map((k) => k.name).sort()).toEqual(["kit", "sounds", "steps"]);
      expect(plan.kept.every((k) => k.by === "paper")).toBe(true);
    });
    it("never removes a visible skill it depends on", () => {
      const plan = planRemoval(idx, ["tool", "sketch", "kit", "sounds", "steps"], "tool");
      expect(plan.remove).toEqual(["tool"]);
    });
    it("takes a library's parts and sweeps support skills nothing needs any more", () => {
      expect(planRemoval(idx, all, "lib").remove.sort()).toEqual(["lib", "part"]);
      // 'video' is gone from the registry: its support skills are left over and nothing needs them.
      const old = planRemoval(idx, ["video", "sounds", "steps"], "video");
      expect(old.remove).toEqual(["sounds", "steps", "video"]);
    });
    it("removes only the named skill when the registry could not be read", () => {
      expect(planRemoval(undefined, all, "sketch")).toEqual({ remove: ["sketch"], kept: [] });
    });
  });
});
