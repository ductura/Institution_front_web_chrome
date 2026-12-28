// ED-SKICA-WEB-LOKALNO: "Novi rad" opens a blank skica at its own address, and the text is still there after a reload
// and from the home page. Local only: the browser's own IndexedDB, no request carries the text. Invented person.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures/test";
import { settle } from "./a11y/check";
import { cssTies } from "./css/pravila";
import { me } from "./fixtures/me";
import { skicaText as t } from "../src/host/student/skica/messages.hr";

test("a new skica opens, keeps its text over a reload and is listed on the home page", async ({ page }) => {
  // A full sheet and both panels fit together at this width.
  await page.setViewportSize({ width: 1920, height: 1000 });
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
  await expect(page.locator("[data-skica-state]")).toHaveText(t.saved);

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
  await page.getByRole("link", { name: t.newWork, exact: true }).click();
  await expect(page).toHaveURL(/\/aplikacija\/student\/skica\/(?!nova)[^/]+$/);
  await expect(text).toHaveText("");
  // ED-OGL-13 (Daniel, 22. 12.): a new work opens at once as the sample paper: its bar, tools, contents, paper, right panel and status bar.
  const frame = await page.evaluate(() => Object.fromEntries(([
    ["bar", "header"], ["tools", "[data-student-tools]"], ["left", "[data-work-experience] aside:nth-of-type(1)"], ["right", ".right-tabs__list"], ["status", "[data-status-bar='package']"],
  ] as const).map(([name, selector]) => [name, (document.querySelector(selector)?.getBoundingClientRect().height ?? 0) > 0])));
  expect(frame).toEqual({ bar: true, tools: true, left: true, right: true, status: true });
  await expect(page.getByRole("tab", { name: "Mentor" })).toHaveCount(0);
  // The bar's tools act on the skica's own text.
  await text.click();
  await page.getByRole("button", { name: "Podebljano" }).click();
  await expect(text).toBeFocused();
  await page.keyboard.type("Jako.");
  await expect(text.locator("strong")).toHaveText("Jako.");
  await page.goto("/aplikacija/");
  await page.getByRole("group", { name: "Prikaz zadataka" }).getByRole("button", { name: /^Skice/ }).click();
  await expect(page.getByRole("region", { name: "Popis zadataka" }).getByText("Bilješke za esej")).toBeVisible();
  expect(sent).toEqual([]);
});

test("the skica in the editor's frame: one CSS rule per property and no sideways scroll, on a computer and a phone", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.goto("/aplikacija/student/skica/nova");
  await expect(page.getByRole("textbox", { name: t.textLabel })).toBeVisible();
  // The name stands once, on the sheet, and no title page names a faculty the skica does not have.
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.locator("[data-paged-cover] > *")).toHaveCount(0);
  const title = page.getByRole("heading", { level: 1 }).getByRole("textbox", { name: t.titleLabel });
  await title.fill("Vrlo dug ogledni naslov skice koji se na listu lomi u nekoliko redaka i ostaje cijeli vidljiv");
  for (const size of [{ width: 1250, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await settle(page);
    expect.soft(await page.evaluate(cssTies), `${size.width} px`).toEqual([]);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${size.width} px`).toBeLessThanOrEqual(0);
    expect.soft(await title.evaluate((field) => field.scrollHeight - field.clientHeight), `${size.width} px`).toBeLessThanOrEqual(1);
    const axe = await new AxeBuilder({ page }).analyze();
    expect.soft(axe.violations.map((found) => `${found.id}: ${found.nodes.map((node) => node.target.join(" ")).join(", ")}`), `${size.width} px`).toEqual([]);
  }
  await title.press("Enter");
  await expect(page.getByRole("textbox", { name: t.textLabel })).toBeFocused();
});

test("the frame's own actions work in a skica: the three-step start, the export and the checks", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.goto("/aplikacija/student/skica/nova");
  await expect(page.getByRole("textbox", { name: t.textLabel })).toBeVisible();

  await page.getByRole("button", { name: "Započni rad u tri koraka" }).click();
  await expect(page.getByRole("dialog")).toContainText("Vrsta rada");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // No saved version exists, so the export offers only what is made from the text itself.
  await page.getByRole("button", { name: "Izvoz rada" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).not.toContainText("Word");
  await page.keyboard.press("Escape");

  const tools = page.locator('[data-side-toggle="right"]');
  await expect(tools).toHaveAttribute("aria-expanded", "false");
  await tools.click();
  await expect(tools).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("tab", { name: "Pregled" }).click();
  await page.getByRole("button", { name: /^Opseg/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(errors).toEqual([]);
});
