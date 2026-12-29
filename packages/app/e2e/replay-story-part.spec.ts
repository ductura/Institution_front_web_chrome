// R-185: printing a chosen part of the story, under the page policy, on screen and on paper.
import { axe, setTheme, settle } from "./a11y/check";
import { annotatedReplay, interruptedReplay, notReceivedReplay, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const SHOTS = process.env.STORY_SHOTS;
// The sheets Chromium actually wrote: one "/Type /Page" object each ("/Pages" is their list).
const sheets = (pdf: Buffer) => pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
test.use({ deviceScaleFactor: SHOTS ? 2 : 1 });

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`the teacher prints a chosen part of the story, ${width} px`, async ({ page }, info) => {
    await page.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { refused: seen });
      document.addEventListener("securitypolicyviolation", (event) => seen.push(`${event.violatedDirective} ${event.blockedURI}`));
      window.print = () => {};
    });
    await page.setViewportSize({ width, height });
    const { path } = await serveReplay(page, "teacher", await annotatedReplay());
    await page.goto(path);
    await setTheme(page, "dark");
    const story = page.locator("details[data-replay-story]");
    await story.locator("summary").first().click();
    const start = story.getByRole("button", { name: "Ispiši odabrani dio" });
    await start.focus();
    await page.keyboard.press("Enter");
    // The same button takes the choice back, so the keyboard does not fall to the top of the page.
    await expect(story.getByRole("button", { name: "Odustani od odabira" })).toBeFocused();
    const print = story.getByRole("button", { name: "Ispiši odabrano" });
    await expect(print).toBeDisabled();
    await expect(story.getByRole("status")).toContainText("Označite cijeli dan");
    const boxes = story.getByRole("row").getByRole("checkbox");
    await boxes.nth(1).focus();
    await page.keyboard.press("Space");
    await boxes.nth(2).check();
    await expect(story.getByRole("checkbox", { name: /cijeli dan/ })).toHaveJSProperty("indeterminate", true);
    await expect(print).toBeEnabled();
    // Each box stands by the first line of its change.
    for (const row of await story.getByRole("row").filter({ has: page.getByRole("checkbox") }).all()) {
      const [box, line] = await row.evaluate((tr) => {
        const range = document.createRange();
        range.selectNodeContents(tr.querySelector("td")!);
        const first = range.getClientRects()[0]!;
        const input = tr.querySelector("input")!.getBoundingClientRect();
        return [input.top + input.height / 2, first.top + first.height / 2];
      });
      expect(Math.abs(box! - line!)).toBeLessThanOrEqual(3);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await axe(page, info, `replay-story-part-${width}`);
    await settle(page);
    if (SHOTS) {
      await story.screenshot({ path: `${SHOTS}/2-odabir-${width}-tamna.png` });
      await story.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.screenshot({ path: `${SHOTS}/3-zaslon-${width}-tamna.png` });
    }

    await print.click();
    await page.emulateMedia({ media: "print" });
    await settle(page);
    const paper = page.locator("[data-story-paper]");
    await expect(paper).toContainText("Ovaj ispis ne sadrži cijeli zapis.");
    await expect(paper.locator("tbody tr")).toHaveCount(2);
    await expect(paper.locator("details[data-record-limits]")).toBeVisible();
    await expect(page.locator("main").first()).toBeHidden();
    const pdf = await page.pdf({ path: SHOTS && width > 1000 ? `${SHOTS}/ispis.pdf` : undefined, format: "A4", margin: { top: "18mm", bottom: "18mm", left: "16mm", right: "16mm" } });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    // Two changes fit one sheet: no empty second one.
    expect(sheets(pdf)).toBe(1);
    expect(await page.evaluate(() => (window as unknown as { refused: string[] }).refused)).toEqual([]);
  });
}

test("a break inside the chosen part is printed", async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  const { path } = await serveReplay(page, "teacher", interruptedReplay());
  await page.goto(path);
  const story = page.locator("details[data-replay-story]");
  await story.locator("summary").first().click();
  const gap = await story.locator("tbody td[colspan]").first().innerText();
  await story.getByRole("button", { name: "Ispiši odabrani dio" }).click();
  await story.getByRole("checkbox", { name: /cijeli dan/ }).first().check();
  await story.getByRole("button", { name: "Ispiši odabrano" }).click();
  await expect(page.locator("[data-story-paper]")).toContainText(gap);
});

test("a break inside the chosen part is printed when the last change is excluded", async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  const { path } = await serveReplay(page, "student", interruptedReplay("IZOSTAVLJENO "));
  await page.goto(path);
  const story = page.locator("details[data-replay-story]");
  await story.locator("summary").first().click();
  const gaps = story.locator("tbody td[colspan]");
  const gap = await gaps.filter({ hasText: "Između promjene 1 i promjene 2" }).innerText();
  await story.getByRole("button", { name: "Ispiši odabrani dio" }).click();
  await story.getByRole("checkbox", { name: /cijeli dan/ }).first().check();
  const rows = story.getByRole("row").getByRole("checkbox");
  await expect(rows).toHaveCount(3);
  await rows.last().uncheck();
  await story.getByRole("button", { name: "Ispiši odabrano" }).click();
  const paper = page.locator("[data-story-paper]");
  await expect(paper).toContainText(gap);
  await expect(paper).toContainText("PRVO");
  await expect(paper).toContainText("NASTAVAK");
  await expect(paper).not.toContainText("IZOSTAVLJENO");
});

test("a short whole story prints on one sheet", async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  const { path } = await serveReplay(page, "teacher", interruptedReplay());
  await page.goto(path);
  const story = page.locator("details[data-replay-story]");
  await story.locator("summary").first().click();
  await story.getByRole("button", { name: "Ispiši", exact: true }).click();
  await expect(page.locator("[data-story-paper]")).toHaveCount(1);
  await page.emulateMedia({ media: "print" });
  expect(sheets(await page.pdf({ format: "A4", margin: { top: "18mm", bottom: "18mm", left: "16mm", right: "16mm" } }))).toBe(1);
});

for (const [role, width, height] of [["student", 390, 844], ["teacher", 1440, 900]] as const) {
  test(`the ${role} can tab straight past a closing story`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width, height });
    const { path } = await serveReplay(page, role, await notReceivedReplay());
    await page.goto(path);
    const story = page.locator("details[data-replay-story]");
    const summary = story.locator(":scope > summary");
    const limits = page.locator("summary").filter({ hasText: "Što zapis ne vidi i ne pokazuje" });
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(story.getByRole("button", { name: "Ispiši odabrani dio" })).toBeVisible();
    await settle(page);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(story).not.toHaveAttribute("open", "");
    await expect(limits).toBeFocused();
    await settle(page);
    await expect(limits).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Enter");
    const print = story.getByRole("button", { name: "Ispiši odabrani dio" });
    await expect(print).toBeVisible();
    await print.focus();
    await expect(print).toBeFocused();
  });

  test(`the ${role} prints the browser report at the start of the chosen part`, async ({ page }) => {
    await page.addInitScript(() => { window.print = () => {}; });
    await page.setViewportSize({ width, height });
    const { path } = await serveReplay(page, role, await notReceivedReplay());
    await page.goto(path);
    const story = page.locator("details[data-replay-story]");
    await story.locator("summary").first().click();
    const report = "Dio koraka pisanja prije promjene 3 nije zaprimljen. Tako je javio preglednik pri slanju. Uzrok nepoznat. Vrsta dokaza: izjavljeno.";
    await expect(story.locator("tbody td[colspan]")).toHaveText(report);
    await story.getByRole("button", { name: "Ispiši odabrani dio" }).click();
    await story.getByRole("checkbox", { name: "3", exact: true }).check();
    await story.getByRole("button", { name: "Ispiši odabrano" }).click();
    await page.emulateMedia({ media: "print" });
    await settle(page);
    const paper = page.locator("[data-story-paper]");
    await expect(paper).toContainText("Odabrane promjene: 1 od 4.");
    await expect(paper.locator("tbody tr")).toHaveCount(2);
    await expect(paper.locator("tbody tr").first()).toHaveText(report);
    await expect(paper).toContainText("Anketa među čitateljima");
    await expect(paper).not.toContainText("Gradska knjižnica");
    await expect(paper).not.toContainText("U nastavku se uspoređuju");
    expect(sheets(await page.pdf({ format: "A4", margin: { top: "18mm", bottom: "18mm", left: "16mm", right: "16mm" } }))).toBe(1);
  });
}
