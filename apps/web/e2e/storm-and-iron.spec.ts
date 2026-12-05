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

test("storm-and-iron works with reduced motion on and reaches the title card", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/examples/storm-and-iron");
  await expect(page.getByRole("img", { name: /armoured sovereign/ })).toBeVisible();
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await page.evaluate((y) => scrollTo(0, y), total * 0.95);
  await expect(page.getByRole("heading", { name: "DOOMSDAY" })).toBeVisible();
});
