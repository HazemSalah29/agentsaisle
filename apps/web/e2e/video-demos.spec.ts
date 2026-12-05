import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

type Skill = {
  name: string;
  internal?: boolean;
  niche?: string;
  demo?: { video?: { file: string; poster: string; alt: string } };
};
const registry = JSON.parse(
  readFileSync(path.join(__dirname, "..", "public", "registry.json"), "utf8"),
) as { skills: Skill[] };
const withVideo = registry.skills.filter((s) => s.demo?.video && !s.internal);
// Only the Video aisle (niches video and animate) lists its players on /aisles/video.
const inVideoAisle = withVideo.filter((s) => s.niche === "video" || s.niche === "animate");

test.describe("sample videos", () => {
  test("there is one for each video skill and look", () => {
    expect(withVideo.map((s) => s.name).sort()).toEqual(
      [
        "animate-atmosphere",
        "animate-ornament",
        "animate-paper",
        "animate-sketch",
        "animate-story",
        "animate-world",
        "design-motion-ui",
        "video-explainer",
        "video-kinetic",
        "video-showcase",
      ].sort(),
    );
  });

  test("every video and poster file is served", async ({ request }) => {
    for (const s of withVideo) {
      const v = s.demo!.video!;
      for (const f of [v.file, v.poster]) {
        const res = await request.get(`/previews/${s.name}/${f}`);
        expect(res.status(), `${s.name}/${f}`).toBe(200);
      }
    }
  });

  test("the Video aisle shows a player for each, which does not autoplay", async ({ page }) => {
    await page.goto("/aisles/video");
    await expect(page.getByRole("heading", { name: "What each one makes" })).toBeVisible();
    const players = page.locator("video");
    await expect(players).toHaveCount(inVideoAisle.length);
    for (let i = 0; i < inVideoAisle.length; i++) {
      const p = players.nth(i);
      await expect(p).toHaveAttribute("poster", /poster\.jpg$/);
      await expect(p).toHaveAttribute("preload", "none");
      expect(await p.evaluate((el: HTMLVideoElement) => el.autoplay || !el.paused)).toBe(false);
    }
  });

  test("a skill page has its sample, with a caption that says the voice is synthetic", async ({
    page,
  }) => {
    await page.goto("/skills/video-kinetic");
    await expect(page.getByRole("heading", { name: "See what it makes" })).toBeVisible();
    await expect(page.locator("video")).toHaveCount(1);
    await expect(page.getByText(/voice is synthetic/)).toBeVisible();
  });

  test("design-motion-ui shows its before and after video on its own page", async ({ page }) => {
    await page.goto("/skills/design-motion-ui");
    await expect(page.locator("video")).toHaveCount(1);
    await expect(page.locator("video")).toHaveAttribute("poster", /poster\.jpg$/);
  });
});
