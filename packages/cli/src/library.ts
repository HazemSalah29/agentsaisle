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

/** What `aisle remove <name>` takes away, and what it leaves because something else still needs it. */
export interface RemovalPlan {
  /** Skills to delete, dependencies first and `name` last. */
  remove: string[];
  /** Skills it would have removed but kept, with the installed skill that still needs each. */
  kept: Array<{ name: string; by: string }>;
}

/**
 * Plans a removal. Removes `name`, the support (`internal`) skills and library parts it brought, and any other support
 * skill that no remaining installed skill needs (left behind by an older install, or by a skill that has since left
 * the registry). A visible skill that `name` depends on is never removed, because the user may have added it on its
 * own. Anything a remaining installed skill still needs is kept. Pure; `index` may be undefined when offline, and then
 * only `name` is removed.
 */
export function planRemoval(
  index: RegistryIndex | undefined,
  installed: string[],
  name: string,
): RemovalPlan {
  if (!index) return { remove: [name], kept: [] };
  const info = (n: string) => index.skills.find((s) => s.name === n);
  const isSupport = (n: string) => info(n)?.internal === true;
  const brought = needsOf(index, name).filter(
    (n) => installed.includes(n) && (isSupport(n) || info(n)?.partOf === name),
  );
  // Installed skills the user is likely to use directly: everything that is not support and not being removed.
  const roots = installed.filter((n) => n !== name && !isSupport(n) && info(n)?.partOf !== name);
  const needed = new Map<string, string>();
  for (const r of roots) for (const n of needsOf(index, r)) if (!needed.has(n)) needed.set(n, r);
  const orphans = installed.filter((n) => n !== name && isSupport(n) && !needed.has(n));
  const gone = new Set<string>([...brought.filter((n) => !needed.has(n)), ...orphans]);
  return {
    remove: [...gone, name],
    kept: brought.filter((n) => needed.has(n)).map((n) => ({ name: n, by: needed.get(n)! })),
  };
}
