import type { RegistryIndex, RegistrySkill } from "@agentsaisle/registry-schema";
import { parseSpec } from "./spec.js";

/** The registry entry a plain `name` or `name@version` points at, or undefined for GitHub installs and unknown names. */
export function libraryOf(index: RegistryIndex, input: string): RegistrySkill | undefined {
  let spec;
  try {
    spec = parseSpec(input);
  } catch {
    return undefined;
  }
  if (spec.kind !== "registry") return undefined;
  const skill = index.skills.find((s) => s.name === spec.name);
  return skill?.requires?.length ? skill : undefined;
}

/** What to install, in order: dependencies and a library's parts first, then the skill, so a failed one leaves no half-installed skill. */
export interface InstallStep {
  input: string;
  /** Inputs that must have installed before this one is tried. */
  needs: string[];
  /** Set when the user did not ask for this one: the skill that needs it as a dependency. */
  via?: string;
}

/**
 * Expands libraries (for example `video`) into their parts and each skill's `dependsOn` into the skills it needs,
 * all the way down (dependencies of dependencies too). Dependencies and parts come first. Order is kept and nothing
 * is installed twice, so two skills that share a dependency name it once. Pure.
 */
export function expandLibraries(inputs: string[], index: RegistryIndex): InstallStep[] {
  const steps: InstallStep[] = [];
  const seen = new Set<string>();
  const add = (input: string, needs: string[] = [], via?: string) => {
    if (seen.has(input)) return;
    seen.add(input);
    steps.push({ input, needs, ...(via ? { via } : {}) });
  };
  const visiting = new Set<string>();
  const visit = (input: string, via?: string) => {
    if (seen.has(input) || visiting.has(input)) return;
    const skill = lookup(index, input);
    if (!skill) {
      add(input, [], via);
      return;
    }
    visiting.add(input);
    const deps = skill.dependsOn ?? [];
    for (const d of deps) visit(d, skill.name);
    const parts = skill.requires ?? [];
    for (const p of parts) add(p, [], via);
    visiting.delete(input);
    add(input, [...deps, ...parts], via);
  };
  for (const input of inputs) visit(input);
  return steps;
}

/** The registry entry a plain `name` or `name@version` points at, or undefined for GitHub installs and unknown names. */
function lookup(index: RegistryIndex, input: string): RegistrySkill | undefined {
  let spec;
  try {
    spec = parseSpec(input);
  } catch {
    return undefined;
  }
  if (spec.kind !== "registry") return undefined;
  return index.skills.find((s) => s.name === spec.name);
}

/** The parts of an installed library, by name (empty when `name` is not a library). */
export function partsOf(index: RegistryIndex | undefined, name: string): string[] {
  return index?.skills.find((s) => s.name === name)?.requires ?? [];
}

/**
 * Everything a skill needs besides itself: its library parts and its dependencies, all the way down, in install
 * order (needed things first). Empty offline or for an unknown name. Pure.
 */
export function needsOf(index: RegistryIndex | undefined, name: string): string[] {
  if (!index) return [];
  const root = index.skills.find((s) => s.name === name);
  if (!root) return [];
  return expandLibraries([name], index)
    .map((s) => s.input)
    .filter((n) => n !== name);
}
