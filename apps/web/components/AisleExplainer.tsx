import type { RegistrySkill } from "@agentsaisle/registry-schema";
import { installCommand } from "../lib/install-command";
import { CopyButton } from "./CopyButton";
import { VideoDemo } from "./VideoDemo";

/** The skills of an aisle that explain themselves in plain words (a `friendly` block), in the given order. Pure. */
export const explainable = (skills: RegistrySkill[]): RegistrySkill[] =>
  skills.filter((s) => s.friendly && !s.internal);

/** One plain-language block per skill: what it makes, one thing to say to try it, and how to add it. */
export function AisleExplainer({ skills }: { skills: RegistrySkill[] }) {
  return (
    <ol className="grid gap-px border border-line-strong bg-line-strong">
      {explainable(skills).map((s) => {
        const f = s.friendly!;
        const idea = f.ideas[0];
        const command = installCommand(s.name);
        return (
          <li
            key={s.name}
            className={`bg-bg p-5 sm:p-6 ${s.demo?.video ? "grid gap-6 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-start" : ""}`}
          >
            <div className="min-w-0">
              <p className="hud-label text-muted">{s.name}</p>
              <h3 className="mt-1 text-xl [overflow-wrap:anywhere]">
                <a href={`/skills/${s.name}`} className="underline-offset-4 hover:underline">
                  {f.headline}
                </a>
              </h3>
              <p className="mt-2 max-w-prose text-base text-muted">{f.intro}</p>
              {idea && (
                <p className="mt-3 max-w-prose text-sm">
                  <span className="hud-label text-accent-ink">Try saying</span> <q>{idea.say}</q>
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <code className="min-w-0 border border-line bg-bg-raised px-3 py-2 font-mono text-sm [overflow-wrap:anywhere]">
                  {command}
                </code>
                <CopyButton text={command} />
              </div>
            </div>
            {s.demo?.video && <VideoDemo skill={s.name} video={s.demo.video} compact />}
          </li>
        );
      })}
    </ol>
  );
}
