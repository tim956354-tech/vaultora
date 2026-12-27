import { test, expect } from "@playwright/test";
test("responsive demo", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByText("Explore demo").click();
  await expect(
    page.getByText("Blue hour.png", { exact: true }).first(),
  ).toBeVisible();
  for (const [width, height] of [
    [375, 812],
    [768, 1024],
    [1366, 768],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: "docs/screenshots/" + width + ".png",
      animations: "disabled",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
});
