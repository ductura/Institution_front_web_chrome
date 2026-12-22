// LM-N4-WEB: right click › "Traži izvor" opens the quick source with the claim; only "Dohvati podatke" sends it.
// Every text here is invented.
import { axe } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

test("right click: Traži izvor fills the search with the sentence and sends nothing by itself", async ({ page }, info) => {
  const fake = generatedServer("puno");
  const searches: unknown[] = [];
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/sources/search") {
      searches.push(request.postDataJSON());
      return route.fulfill({ json: { results: [{ source: { type: "book", title: "Ogledni vrt", authors: [{ name: "Oglednić, Ana" }], year: 2020 } }] } });
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    return route.fulfill(response);
  });
  await page.goto(`/aplikacija${work.path}`);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);

  await sheet.locator("p").filter({ hasText: /\S{3}/ }).first().click();
  await sheet.locator("p").filter({ hasText: /\S{3}/ }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Traži izvor" }).click();

  const dialog = page.getByRole("dialog", { name: "Traži izvor" });
  await expect(dialog).toBeVisible();
  const field = dialog.getByRole("textbox", { name: "DOI, ISBN ili naslov" });
  await expect(field).not.toHaveValue("");
  await expect(dialog.getByRole("link", { name: "CROSBI" })).toBeVisible();
  expect(searches).toEqual([]);
  await axe(page, info, "trazi-izvor");

  await field.fill("ogledni vrt");
  await dialog.getByRole("button", { name: "Dohvati podatke" }).click();
  await expect.poll(() => searches).toEqual([{ query: "ogledni vrt" }]);
});
