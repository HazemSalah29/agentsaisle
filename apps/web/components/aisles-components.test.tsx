import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Badge } from "./Badge";
import { AisleExplainer, explainable } from "./AisleExplainer";
import { ElsewhereCard } from "./ElsewhereCard";

describe("Badge", () => {
  it("has a label and an icon, so it does not rely on color alone", () => {
    const html = renderToStaticMarkup(<Badge kind="scripts" />);
    expect(html).toContain("Runs scripts");
    expect(html).toContain("<svg");
  });
  it("no longer has an untested state", () => {
    expect(renderToStaticMarkup(<Badge kind="official" />)).not.toMatch(/untested/i);
  });
});

describe("ElsewhereCard", () => {
  const entry = {
    name: "frontend-design",
    author: "Someone",
    repo: "o/r",
    path: "skills/frontend-design",
    description: "A short line.",
    license: "Apache-2.0",
    aisle: "web-design",
  };

  it("links out to GitHub safely and shows the author and license", () => {
    const html = renderToStaticMarkup(<ElsewhereCard entry={entry} />);
    expect(html).toContain('href="https://github.com/o/r/tree/HEAD/skills/frontend-design"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Someone");
    expect(html).toContain("Apache-2.0");
    expect(html).toContain("Open on GitHub");
  });

  it("never offers an install command", () => {
    const html = renderToStaticMarkup(<ElsewhereCard entry={entry} />);
    expect(html).not.toMatch(/npx|aisle add|install/i);
  });
});

describe("AisleExplainer", () => {
  const sk = (name: string, extra: Record<string, unknown> = {}) =>
    ({ name, ...extra }) as unknown as import("@agentsaisle/registry-schema").RegistrySkill;
  const friendly = {
    headline: "Words that hit.",
    intro: "Big bold words pop in time with the voice.",
    ideas: [{ title: "T", text: "x", say: "Make a punchy video" }],
  };

  it("lists only skills that explain themselves and are not support skills", () => {
    const skills = [
      sk("video-kinetic", { friendly }),
      sk("video-core", { friendly, internal: true }),
      sk("plain"),
    ];
    expect(explainable(skills).map((s) => s.name)).toEqual(["video-kinetic"]);
  });

  it("shows what it makes, a phrase to try and the add command", () => {
    const html = renderToStaticMarkup(
      <AisleExplainer skills={[sk("video-kinetic", { friendly })]} />,
    );
    expect(html).toContain("Words that hit.");
    expect(html).toContain("Make a punchy video");
    expect(html).toContain("npx @agentsaisle/cli add video-kinetic");
    expect(html).toContain('href="/skills/video-kinetic"');
  });
});
