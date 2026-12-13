import { expect, test } from "./fixtures/test";

const sample = "/aplikacija/studio60/index.html";

test("the mentor sample exposes 60 actions across 49 tools and keeps the submitted paper read-only", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const result = await page.goto(sample);
  expect(result?.headers()["content-security-policy"]).toContain("connect-src 'none'");
  await expect(page.locator("#paper")).toContainText("Politička participacija mladih");
  await page.locator('[data-studio="home"]').first().click();
  const search = page.getByRole("searchbox", { name: "Pretraži sve alate" });
  await expect(search).toBeVisible();
  const matches = await search.evaluate((input) => {
    const field = input as HTMLInputElement;
    return Array.from({ length: 60 }, (_, i) => {
      field.value = String(i + 1);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      const hits = document.querySelectorAll<HTMLElement>(".d-directory button:not([hidden])");
      return hits.length === 1 ? hits[0]!.dataset.dgo : null;
    });
  });
  expect(matches.every(Boolean)).toBe(true);
  expect(new Set(matches).size).toBe(49);
  await search.fill("60");
  await search.press("Enter");
  await expect(page.locator("#d30-title")).toHaveText("Putovnica rada");
  await page.locator("button.d-return").click();
  await expect(page.locator("#paper [contenteditable=true]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a local defence receives evidence and a second interpretation in another tab", async ({ page, context }) => {
  await page.goto(sample + "?studio=live");
  const pair = context.waitForEvent("page");
  await page.locator("[data-do=cm-pair]").first().click();
  const student = await pair;
  await expect(student.locator(".d-content")).toBeVisible();
  await page.locator("[data-do=cm-start]").click();
  for (const explanation of ["Prvo ogledno obrazloženje.", "Drugo ogledno obrazloženje."]) {
    await expect(student.locator("#cm-argument")).toBeVisible();
    await student.locator("#cm-source").selectOption({ index: 2 });
    await student.locator("[data-do=cm-frag]").first().click();
    await student.locator("#cm-argument").fill(explanation);
    await student.locator("[data-do=cm-answer]").click();
    await expect(page.getByText(explanation, { exact: true }).first()).toBeVisible();
    if (explanation.startsWith("Prvo")) await page.locator("[data-do=cm-against]").click();
  }
  await page.locator("[data-do=cm-close]").click();
  await expect(page.getByText("Zapisnik je sačuvan.", { exact: true }).first()).toBeVisible();
});

test("the student role can edit a separate example and never changes the submitted manuscript", async ({ page }) => {
  await page.goto(sample + "?studio=home");
  await page.locator("[data-sys=role]").click();
  await page.getByRole("link", { name: "Otvori nacrt za pisanje" }).click();
  const paragraph = page.locator("#writing p").first();
  const change = "Izmišljena dopuna odlomka o sudjelovanju mladih.";
  await paragraph.fill(change);
  await page.reload();
  await expect(paragraph).toHaveText(change);
  await page.getByRole("button", { name: "Vrati izvornik" }).click();
  await page.getByRole("button", { name: "Vrati tekst" }).click();
  await expect(paragraph).not.toHaveText(change);
  await page.getByRole("button", { name: "Poništi" }).click();
  await expect(paragraph).toHaveText(change);
  await page.goto(sample);
  await expect(page.locator("#paper")).toContainText("Politička participacija mladih");
  await expect(page.locator("#paper")).not.toContainText(change);
});

test("a local PDF can be read in Studio without sending it to the API", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/api/")) calls.push(request.url()); });
  await page.goto(sample + "?studio=pdf");
  await page.locator("#src-upload").setInputFiles("public/studio60/studio/source-assets/ogledni-prilog.pdf");
  await expect(page.locator("canvas.src-sheet")).toBeVisible({ timeout: 15000 });
  await page.locator("[data-do=src-next]").click();
  await expect(page.locator('canvas[aria-label^="Stranica 2"]')).toBeVisible();
  expect(calls).toEqual([]);
});
