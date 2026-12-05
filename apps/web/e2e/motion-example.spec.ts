import { expect, test } from "@playwright/test";

test.describe("design-motion-ui example", () => {
  test("switching personality updates the token readout and the toast opens and closes", async ({
    page,
  }) => {
    await page.goto("/examples/motion-ui");
    await expect(page.getByText("base 240 ms")).toBeVisible();
    await page.getByRole("button", { name: "premium" }).click();
    await expect(page.getByText("base 400 ms")).toBeVisible();
    await page.getByRole("button", { name: "Show toast" }).click();
    await expect(page.getByRole("status")).toHaveText(/Saved/);
    await page.getByRole("button", { name: "Dismiss toast" }).click();
    await expect(page.getByRole("status")).toHaveCount(0);
  });

  test("the skill page embeds the film demo and hides the site chrome inside it", async ({
    page,
  }) => {
    await page.goto("/skills/design-motion-ui");
    const frame = page.frameLocator("iframe");
    await expect(frame.getByRole("img", { name: /hooded figure/ })).toBeVisible();
    await expect(frame.getByRole("link", { name: "Skills" })).toHaveCount(0);
  });

  test("the film demo scrolls to its title card and works with reduced motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/examples/film");
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await page.evaluate((y) => scrollTo(0, y), total * 0.97);
    await expect(page.getByRole("heading", { name: "THE LAST STORM" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
});
