// ED-SKICA-WEB-LOKALNO: "Novi rad" opens a blank skica at its own address, and the text is still there after a reload
// and from the home page. Local only: the browser's own IndexedDB, no request carries the text. Invented person.
import { expect, test } from "./fixtures/test";
import { me } from "./fixtures/me";
import { skicaText as t } from "../src/host/student/skica/messages.hr";

test("a new skica opens, keeps its text over a reload and is listed on the home page", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  const sent: string[] = [];
  page.on("request", (request) => { if ((request.postData() ?? "").includes("Prva misao")) sent.push(request.url()); });

  await page.goto("/aplikacija/student/skica/nova");
  await expect(page).toHaveURL(/\/aplikacija\/student\/skica\/(?!nova)[^/]+$/);
  const text = page.getByRole("textbox", { name: t.textLabel });
  await page.getByLabel(t.titleLabel).fill("Bilješke za esej");
  await text.click();
  await page.keyboard.type("Prva misao.");
  await expect(page.getByText(t.saved, { exact: true })).toBeVisible();

  // No frame around the text while writing; coming back by keyboard shows a cue in the margin.
  await expect(text).toHaveCSS("outline-style", "none");
  await expect(text).toHaveCSS("box-shadow", "none");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(text).toBeFocused();
  await expect(text).not.toHaveCSS("box-shadow", "none");

  await page.reload();
  await expect(text).toContainText("Prva misao.");
  await expect(page.getByLabel(t.titleLabel)).toHaveValue("Bilješke za esej");

  await page.goto("/aplikacija/");
  await page.getByRole("button", { name: t.newWork, exact: true }).click();
  await expect(page).toHaveURL(/\/aplikacija\/student\/skica\/(?!nova)[^/]+$/);
  await expect(text).toHaveText("");
  await page.goto("/aplikacija/");
  await expect(page.getByText("Bilješke za esej")).toBeVisible();
  expect(sent).toEqual([]);
});
