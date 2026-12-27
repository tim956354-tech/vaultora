import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("upload and download original bytes", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Create account").click();
  await page.getByLabel("Full name").fill("Rowan");
  await page.getByLabel("Email").fill(crypto.randomUUID() + "@example.test");
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await page.getByText("Register", { exact: true }).click();
  page.once("dialog", (d) => d.accept("Private"));
  await page.getByText("Personal drive").click();
  const file = Buffer.from("Read this in April.");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "Letter.txt",
      mimeType: "text/plain",
      buffer: file,
    });
  await expect(page.getByText("Letter.txt").first()).toBeVisible();
  await page.reload();

  await page.getByText("Letter.txt").click();
  const event = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download", exact: true }).click();
  const result = await event;
  expect(await readFile(await result.path())).toEqual(file);
  await page
    .getByLabel("Upload new version")
    .setInputFiles({
      name: "Letter.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("New draft"),
    });
  await page.getByText("Restore version").click();
  await expect(page.getByText(/^v3 /)).toBeVisible();
  const path = await page
    .getByRole("link", { name: "Download", exact: true })
    .getAttribute("href");
  expect(await (await page.request.get(path!)).body()).toEqual(file);
  page.once("dialog", (d) => d.accept());
  await page.locator(".properties").getByText("Trash", { exact: true }).click();
  await expect(page.getByText("Letter.txt")).toHaveCount(0);
  await page.getByRole("button", { name: "Trash", exact: true }).click();
  await page.getByText("Letter.txt").click();
  await page.getByText("Restore to all files").click();
  await page.getByRole("complementary").getByText("All files").click();
  await expect(page.getByText("Letter.txt").first()).toBeVisible();
});
