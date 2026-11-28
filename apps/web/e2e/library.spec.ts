import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { openDetails } from "./helpers";

type Skill = { name: string; internal?: boolean; partOf?: string; dependsOn?: string[] };
const registry = JSON.parse(
  readFileSync(path.join(__dirname, "..", "public", "registry.json"), "utf8"),
) as { skills: Skill[] };
// A visible skill that brings support skills with it. video-kinetic's support skills have none of their own.
const skill = registry.skills.find((s) => s.name === "video-kinetic")!;
const parts = skill.dependsOn!;
const part = parts[0]!;
const owner = registry.skills
  .filter((s) => !s.internal && !s.partOf && s.dependsOn?.includes(part))
  .map((s) => s.name)
  .sort()[0]!;

test.describe("a skill that brings other skills", () => {
  test("the catalog shows the skill once and not its support skills", async ({ page }) => {
    await page.goto("/skills");
    await expect(
      page.getByRole("heading", { name: skill.name, level: 2, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: part, level: 2, exact: true })).toHaveCount(0);
  });

  test("the page speaks plainly, and tucks the support skills away, each linking to its own page", async ({
    page,
  }) => {
    await page.goto(`/skills/${skill.name}`);
    await expect(page.getByRole("heading", { name: "What you can ask for" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Add, update or remove" })).toBeVisible();
    await openDetails(page);
    await expect(
      page.getByRole("heading", { name: `Built from ${parts.length} parts` }),
    ).toBeVisible();
    await page.getByRole("link", { name: part, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/skills/${part}$`));
    await expect(page.getByText("is a part of the")).toBeVisible();
    await expect(page.getByText(new RegExp(`add ${owner}`)).first()).toBeVisible();
  });

  test("add, update and remove each show their own line, and the scope switch adds --global", async ({
    page,
  }) => {
    await page.goto(`/skills/${skill.name}`);
    const line = page.locator("#manage-panel code");
    await expect(line).toContainText(`add ${skill.name}`);
    await page.getByRole("tab", { name: "Update" }).click();
    await expect(line).toContainText(`update ${skill.name}`);
    await page.getByRole("tab", { name: "Remove" }).click();
    await page.getByLabel(/All my projects/).check();
    await expect(line).toContainText(`remove ${skill.name} --global`);
  });
});
