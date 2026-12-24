import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";

import { setTheme, WCAG_TAGS } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { CITED, EARLIER, id, PASSAGE, submittedPath, teacherSubmitted } from "./fixtures/teacher-submitted";
import { teacherReturns } from "./fixtures/teacher-submitted-more";

test("a teacher reads a new submitted work, notes a passage and concludes the review", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const saved = await teacherSubmitted(page);
  await page.goto(submittedPath);
  const work = page.getByRole("region", { name: "Predani rad", exact: true });
  await expect(work.getByText(PASSAGE)).toBeVisible();
  await expect(work.getByRole("heading", { name: "Gradski vrtovi u kvartu" })).toBeVisible();
  // The reader takes the whole window, as the frame of a work in progress does.
  expect(await page.locator("[data-predani-rad]").evaluate((el) => [el.getBoundingClientRect().left, el.getBoundingClientRect().width - document.documentElement.clientWidth])).toEqual([0, 0]);

  // Everything the student wrote is there, drawn by our engine: a subheading, both lists, a quote and a table.
  await expect(work.getByRole("heading", { name: "Dogovor o radu" })).toBeAttached();
  await expect(work.locator('[data-marker="2."]')).toHaveText("Zajednički alat");
  await expect(work.locator('[data-marker="•"]')).toHaveText("Sastanak jednom mjesečno");
  await expect(work.locator("[data-quote]")).toHaveText("Vrt je onoliko živ koliko su živi dogovori oko njega.");
  await expect(work.locator("table")).toContainText("Sjever");

  // A reading mark is kept and taken back when it is refused.
  await work.getByRole("button", { name: "Označi kao pročitano" }).first().click();
  await expect.poll(() => saved.read).toEqual([id(1)]);

  // A note on a paragraph, then the letter the student gets.
  await work.locator(`[data-act="at:${id(13)}"]`).click();
  await page.getByRole("button", { name: "Osvrt uz tekst" }).click();
  await page.locator("#entry").fill("Lijepo zaokruženo.");
  await page.getByRole("button", { name: "Spremi bilješku" }).click();
  await expect(work.locator("mark.fr-hit")).toHaveText("Vrt opstaje kada posao nije ovisan o jednoj osobi.");
  expect(saved.notes).toMatchObject([{ kind: "sugg", state: "draft", anchor: { nodeId: id(13) } }]);

  await page.locator('[data-act="review"]:visible').first().click();
  await page.locator("#reflection").fill("Rad jasno pokazuje što drži vrt na okupu.");
  await page.getByRole("button", { name: "Pregledaj kao student" }).click();
  await page.getByRole("button", { name: "Zaključi pregled" }).click();
  await expect(page.getByRole("dialog", { name: "Pregled zaključen" })).toBeVisible();
  expect(saved.letter.published).toMatchObject({ text: "Rad jasno pokazuje što drži vrt na okupu." });
  expect(saved.notes).toMatchObject([{ state: "confirmed" }]);

  // The student's review as a file, and the conversation in the mentor's view.
  const download = page.waitForEvent("download");
  await page.getByRole("dialog").getByRole("button", { name: "Preuzmi osvrt" }).click();
  expect((await download).suggestedFilename()).toMatch(/^Ductura_Osvrt_V\d+\.html$/);

  // The earlier submission is read once: for the signs beside changed paragraphs, and then for the comparison.
  await page.getByRole("dialog").getByRole("button", { name: "Gotovo" }).click();
  await page.locator('[data-act="view:diff"]:visible').first().click();
  await expect(work.locator("ins").first()).toBeVisible();
  expect(saved.versionsRead).toEqual([EARLIER]);
  expect(errors).toEqual([]);
});

test("a teacher who comes back sees what changed since the comments, and goes on to the next work", async ({ page }) => {
  await teacherReturns(page);
  await page.goto(submittedPath);
  const work = page.getByRole("region", { name: "Predani rad", exact: true }), popup = page.locator("#popup");
  await expect(page.locator("#return-spot").getByRole("button", { name: "Nastavi: Kako vrt traje" })).toBeVisible();

  // The paragraph that differs from the first submission carries a sign that opens the difference.
  await expect(work.locator(".fr-changed")).toHaveCount(1);
  await work.locator(".fr-changed").click();
  await expect(popup.locator("ins").first()).toBeVisible();
  await popup.getByRole("button", { name: "Zatvori" }).last().click();

  // K goes through the comments in the order of the text; each says whether its paragraph changed.
  await page.keyboard.press("k");
  await expect(work.locator(".fr-hit")).toHaveText("Zajednički vrtovi");
  await page.keyboard.press("k");
  await expect(work.locator(".fr-hit")).toHaveText("Vrt opstaje kada");
  const rail = page.locator("#rail");
  await expect(rail.getByRole("button", { name: `Promijenjeno od V${EARLIER}` })).toHaveCount(1);
  await expect(rail.getByText(`Bez promjene od V${EARLIER}`)).toBeVisible();

  // A saved comment goes into the message; Esc in the bank gives the written text back.
  await page.locator('[data-act="review"]:visible').first().click();
  await page.locator("#reflection").fill("Dobar rad.");
  await popup.getByRole("button", { name: "Iz banke" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#reflection")).toHaveValue("Dobar rad.");
  await popup.getByRole("button", { name: "Iz banke" }).click();
  await popup.getByRole("button", { name: "Navedite izvor" }).click();
  await expect(page.locator("#reflection")).toHaveValue("Dobar rad.\n\nNavedite izvor ove tvrdnje.");
  await popup.getByRole("button", { name: "Pregledaj kao student" }).click();
  await popup.getByRole("button", { name: "Zaključi pregled" }).click();
  await expect(popup.getByRole("link", { name: "Sljedeći rad" })).toHaveAttribute("href", new RegExp(id(700)));
});

test("prints the whole work, not the window", async ({ page }) => {
  await teacherSubmitted(page);
  await page.goto(submittedPath);
  await expect(page.getByRole("region", { name: "Predani rad", exact: true }).locator("table")).toBeAttached();
  await page.evaluate(() => { window.print = () => {}; });
  await page.locator('#mast [data-act="exports"]').click();
  await page.locator('#popup [data-act="print"]').click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#fr-print")).toContainText("Vrt opstaje kada posao nije ovisan o jednoj osobi.");
  await expect(page.locator("#fr-print table")).toBeVisible();
  await expect(page.locator("#folio")).toBeHidden();
  // The shell glides the page when the paper is narrower than the window; on paper the work must already be in place.
  await page.locator("[data-page]").evaluate((main) => { main.animate([{ transform: "translateX(300px)" }, { transform: "translateX(300px)" }], { duration: 60_000 }); });
  expect((await page.locator("#fr-print").boundingBox())!.x).toBe(0);
});

test("a conversation opens in the mentor's view at its comment", async ({ page }) => {
  await teacherSubmitted(page);
  await page.goto(submittedPath);
  await page.locator('#rail [data-act="panel:remarks"]').click();
  await page.locator("#rail").getByRole("link", { name: "Razgovor" }).click();
  await expect(page).toHaveURL(/prikaz=mentorski&komentar=1$/);
  await expect(page.locator('[data-tool="comments"]').getByText("Dodan je primjer rasporeda.")).toBeVisible();
});

test("on a phone a dialog is a sheet from the bottom, not the whole screen", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 860 });
  await teacherSubmitted(page);
  await page.goto(submittedPath);
  await page.locator("#mast").getByRole("button", { name: "Završni osvrt" }).click();
  // Polled: the sheet grows into place while it opens.
  const box = async () => (await page.locator("#popup").boundingBox())!;
  await expect.poll(async () => (await box()).width).toBe(400);
  await expect.poll(async () => Math.round((await box()).y + (await box()).height)).toBe(860);
  expect((await box()).y).toBeGreaterThan(60);
});

test("the submitted work has no accessibility findings in either theme", async ({ page }) => {
  await teacherSubmitted(page);
  await page.goto(submittedPath);
  await expect(page.getByRole("region", { name: "Predani rad", exact: true }).locator("table")).toBeAttached();
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(violations.map((item) => [item.id, item.nodes.map((node) => node.target)]), theme).toEqual([]);
  }
});

test("without the address of the reader the page stays as it was", async ({ page }) => {
  await teacherSubmitted(page);
  await page.goto(submittedPath.replace("?prikaz=predano", ""));
  await expect(page.locator("[data-predani-rad]")).toHaveCount(0);
  await expect(page.getByText(PASSAGE).first()).toBeVisible();
});

test("the submitted work, its print and its file cite in the style of that submission", async ({ page }) => {
  await teacherSubmitted(page, { work: CITED, style: "ieee" });
  await page.goto(submittedPath);
  const cited = "Vrt opstaje [1] kada posao nije ovisan o jednoj osobi.";
  const work = page.getByRole("region", { name: "Predani rad", exact: true });
  await expect(work.locator(`[data-p="${id(13)}"]`)).toHaveText(cited);
  await expect(page.locator("#notice")).toHaveText("");

  // The citation is not the author's text: a note on the paragraph still finds its place around it.
  await work.locator(`[data-act="at:${id(13)}"]`).click();
  await page.getByRole("button", { name: "Osvrt uz tekst" }).click();
  await page.locator("#entry").fill("Lijepo zaokruženo.");
  await page.getByRole("button", { name: "Spremi bilješku" }).click();
  await expect(work.locator("mark.fr-hit")).toHaveText(["Vrt opstaje ", " kada posao nije ovisan o jednoj osobi."]);

  const download = page.waitForEvent("download");
  await page.locator('#mast [data-act="exports"]').click();
  await page.locator('#popup [data-act="text"]').click();
  const file = await readFile(await (await download).path(), "utf8");
  expect(await page.evaluate((html) => new DOMParser().parseFromString(html, "text/html").body.textContent, file)).toContain(cited);

  await page.evaluate(() => { window.print = () => {}; });
  await page.locator('#mast [data-act="exports"]').click();
  await page.locator('#popup [data-act="print"]').click();
  await expect(page.locator("#fr-print")).toContainText(cited);
});

test("a submitted work whose style cannot be read says so and cites in the default style", async ({ page }) => {
  await teacherSubmitted(page, { work: CITED, style: null });
  await page.goto(submittedPath);
  const notice = page.getByRole("status").filter({ hasText: "Stil navođenja ovog rada nije bilo moguće učitati. Navodi su prikazani u zadanom stilu." });
  await expect(notice).toBeVisible();
  await expect(page.getByRole("region", { name: "Predani rad", exact: true }).locator(`[data-p="${id(13)}"]`)).toHaveText("Vrt opstaje (Oglednić, 2019) kada posao nije ovisan o jednoj osobi.");

  // It pushes the text down instead of lying over it, at every width, and another message does not take its place.
  await page.locator('#mast [data-act="exports"]').click();
  await page.locator('#popup [data-act="text"]').click();
  await expect(page.getByText("Rad je preuzet.")).toBeVisible();
  for (const width of [1440, 1250, 1050, 400]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(notice).toBeVisible();
    const [bar, own, text] = await Promise.all(["#bar", "#standing", "#flow"].map((at) => page.locator(at).boundingBox()));
    expect(own!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height - 1);
    expect(own!.y + own!.height).toBeLessThanOrEqual(text!.y + 1);
  }
});

test("a submitted work waits for its style, so no citation is shown in another one", async ({ page }) => {
  await teacherSubmitted(page, { work: CITED, style: "ieee" });
  let release = () => {};
  const held = new Promise<void>((done) => { release = done; });
  await page.route("**/submissions/citation-styles", async (route) => { await held; await route.fallback(); });
  await page.goto(submittedPath);
  await expect(page.getByText("Učitavam rad s poslužitelja…")).toBeVisible();
  await expect(page.getByText("Vrt opstaje")).toHaveCount(0);
  release();
  await expect(page.getByRole("region", { name: "Predani rad", exact: true }).locator(`[data-p="${id(13)}"]`)).toHaveText("Vrt opstaje [1] kada posao nije ovisan o jednoj osobi.");
});
