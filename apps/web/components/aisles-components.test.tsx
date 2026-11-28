import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Badge } from "./Badge";
import { AisleExplainer, explainable } from "./AisleExplainer";
import { VideoDemo, clock } from "./VideoDemo";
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

describe("VideoDemo", () => {
  const video = {
    file: "demo.mp4",
    poster: "poster.jpg",
    alt: "A vertical sample.",
    caption: "A 10-second sample. The voice is synthetic.",
    seconds: 10,
  };

  it("formats the length as minutes and seconds", () => {
    expect(clock(40.2)).toBe("0:40");
    expect(clock(10)).toBe("0:10");
    expect(clock(75)).toBe("1:15");
  });

  it("is a controlled player with a poster that loads nothing until played and never autoplays", () => {
    const html = renderToStaticMarkup(<VideoDemo skill="animate-sketch" video={video} />);
    expect(html).toContain("<video");
    expect(html).toContain("controls");
    expect(html).toContain('preload="none"');
    expect(html).not.toContain("autoplay");
    expect(html).toContain('poster="/previews/animate-sketch/poster.jpg"');
    expect(html).toContain('src="/previews/animate-sketch/demo.mp4"');
    expect(html).toContain('aria-label="A vertical sample."');
    expect(html).toContain("The voice is synthetic.");
    expect(html).toContain("Sample · 0:10");
  });

  it("leaves out the caption when compact", () => {
    const html = renderToStaticMarkup(<VideoDemo skill="x" video={video} compact />);
    expect(html).not.toContain("The voice is synthetic.");
    expect(html).toContain("Sample · 0:10");
  });
});

describe("AisleExplainer with a sample video", () => {
  it("shows the player next to the skill's explanation", () => {
    const skill = {
      name: "video-kinetic",
      friendly: {
        headline: "Words that hit.",
        intro: "Big bold words.",
        ideas: [{ title: "T", text: "x", say: "Make a punchy video" }],
      },
      demo: {
        screenshots: [],
        video: { file: "demo.mp4", poster: "poster.jpg", alt: "a", caption: "c", seconds: 20 },
      },
    } as unknown as import("@agentsaisle/registry-schema").RegistrySkill;
    const html = renderToStaticMarkup(<AisleExplainer skills={[skill]} />);
    expect(html).toContain("<video");
    expect(html).toContain("/previews/video-kinetic/demo.mp4");
  });
});
