import type { RegistryIndex, RegistrySkill } from "@agentsaisle/registry-schema";

/** Skills shown in the catalog: a library appears once, its parts are shown on the library's page. Pure. */
export const listedSkills = <T extends { partOf?: string; internal?: boolean }>(skills: T[]): T[] =>
  skills.filter((s) => !s.partOf && !s.internal);

/** The parts of a library, in name order. Empty for any other skill. Pure. */
export function partsOfLibrary(index: RegistryIndex, skill: RegistrySkill): RegistrySkill[] {
  const names = new Set(skill.requires ?? []);
  return index.skills.filter((s) => names.has(s.name)).sort((a, b) => a.name.localeCompare(b.name));
}

/** Everything a skill needs besides itself: its library parts and its dependencies, all the way down, by name. Pure. */
export function needsOf(index: RegistryIndex, skill: RegistrySkill): RegistrySkill[] {
  const byName = new Map(index.skills.map((s) => [s.name, s]));
  const seen = new Set<string>([skill.name]);
  const walk = (s: RegistrySkill) => {
    for (const n of [...(s.requires ?? []), ...(s.dependsOn ?? [])]) {
      const next = byName.get(n);
      if (!next || seen.has(n)) continue;
      seen.add(n);
      walk(next);
    }
  };
  walk(skill);
  seen.delete(skill.name);
  return [...seen].map((n) => byName.get(n)!).sort((a, b) => a.name.localeCompare(b.name));
}

/** The visible skills that bring a support skill with them, in name order. Empty for any other skill. Pure. */
export function supportOwners(index: RegistryIndex, skill: RegistrySkill): RegistrySkill[] {
  if (!skill.internal) return [];
  return index.skills
    .filter((s) => !s.internal && !s.partOf && needsOf(index, s).some((n) => n.name === skill.name))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The library a part belongs to, if any. Pure. */
export const libraryOfPart = (
  index: RegistryIndex,
  skill: RegistrySkill,
): RegistrySkill | undefined =>
  skill.partOf ? index.skills.find((s) => s.name === skill.partOf) : undefined;
