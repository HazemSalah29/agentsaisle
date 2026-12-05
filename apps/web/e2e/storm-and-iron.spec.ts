import { expect, test } from "@playwright/test";

test("storm-and-iron scrolls from the first scene to the title card without horizontal overflow", async ({
  page,
}) => {
  await page.goto("/examples/storm-and-iron");
  await expect(page.getByRole("img", { name: /armoured sovereign/ })).toBeVisible();
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await page.evaluate((y) => scrollTo(0, y), total * 0.95);
  await expect(page.getByRole("heading", { name: "DOOMSDAY" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("storm-and-iron respects reduced motion: no flash overlay is lit", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/examples/storm-and-iron");
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await page.evaluate((y) => scrollTo(0, y), total * 0.685);
  await page.waitForTimeout(600);
  const maxOpacity = await page.evaluate(() =>
    Math.max(
      0,
      ...[...document.querySelectorAll<HTMLElement>(".bg-white.absolute")].map((e) =>
        Number(getComputedStyle(e).opacity),
      ),
    ),
  );
  expect(maxOpacity).toBe(0);
});
