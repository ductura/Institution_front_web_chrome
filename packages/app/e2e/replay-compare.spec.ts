import { test, expect } from "./fixtures/test";
import { interruptedReplay, annotatedReplay, FIRST_PART, OWN_TEXT, SECOND_PART, serveReplay } from "./fixtures/replay-annotations";

for (const role of ["student", "teacher"] as const) {
  test(role + " compares adjacent changes, holds the earlier page and resumes from the same step", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path + "?promjena=2");
    const pop = page.locator("[data-rp-window]");
    const toggle = pop.getByRole("button", { name: "Usporedi verzije" });
    const slider = pop.getByLabel("Položaj u zapisu");
    const pages = pop.getByRole("document");
    // The bar's own speed; on a phone it is out of sight, with the same speed in the settings.
    const speed = pop.locator('button[aria-label^="Brzina "]');
    await expect(speed).toHaveText("2×");
    await toggle.click();
    await expect(speed).toHaveText("1×");
    await expect(pages).toHaveCount(2);
    // As in the prototype: the left page is the start (no version was submitted), the right one the step shown, each headed by its line.
    await expect(pages.first()).toContainText("Početak");
    await expect(pages.first()).not.toContainText(OWN_TEXT);
    await expect(pages.last()).toContainText("Sada, promjena 2");
    await expect(pages.last()).toContainText(OWN_TEXT + FIRST_PART);
    await expect(pop.getByText("Isto", { exact: true })).toHaveCount(0);
    await slider.press("ArrowRight");
    await expect(pages.last()).toContainText(SECOND_PART);
    await expect(pages.first()).not.toContainText(OWN_TEXT);
    const keep = async (word: "Zadrži" | "Otpusti") => {
      await pop.getByRole("button", { name: "Postavke", exact: true }).click();
      await pop.getByRole("button", { name: "Ostalo, Otvori", exact: true }).click();
      await pop.getByRole("button", { name: "Verzija za usporedbu, " + word, exact: true }).click();
    };
    await keep("Zadrži");
    await slider.press("ArrowRight");
    const added = pages.last().locator('[data-diff="added"]');
    await expect.poll(() => added.evaluateAll(els => els.map(el => el.textContent).join(""))).toContain(SECOND_PART.trim());
    await keep("Otpusti");
    await expect(pages.first()).toContainText("Početak");
    for (const [width, height] of [[320, 640], [390, 844], [844, 390], [1024, 768], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => pop.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
      const rects = await pages.evaluateAll(els => els.map(el => el.getBoundingClientRect()));
      if (width < 700) expect(rects[1]!.top).toBeGreaterThan(rects[0]!.top);
      else expect(rects[1]!.left).toBeGreaterThan(rects[0]!.left);
    }
    await pop.locator("[data-play]").click();
    await expect(slider).toHaveValue("5");
    await expect(pages.first()).not.toContainText("zalijepljena");
    await expect(pages.last()).toContainText("zalijepljena");
    await toggle.click();
    await expect(pages).toHaveCount(1);
    await expect(speed).toHaveText("2×");
    await expect(slider).toHaveValue("5");
    // The track runs over the changes, so its Home is the first change, as the help says.
    await slider.press("Home");
    await toggle.click();
    await expect(pages.first()).not.toContainText(OWN_TEXT);
    await expect(pages.last()).toContainText("Sada, promjena 1");
    await expect(pages.last()).toContainText(OWN_TEXT);
    await expect(pages.last()).not.toContainText(FIRST_PART);
    await slider.press("ArrowRight");
    await expect(pages.first()).not.toContainText(OWN_TEXT);
    await expect(pages.last()).toContainText(OWN_TEXT + FIRST_PART);
  });
}

test("comparison uses the verified restored document after a recording gap", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", interruptedReplay());
  await page.goto(path + "?promjena=2");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const pages = pop.getByRole("document");
  // The left page is the start (no version was submitted); the right one is read from the restored document, not from the broken chain.
  await expect(pages.first()).toContainText("Početak");
  await expect(pages.first()).not.toContainText("PRVO");
  await expect(pages.last()).toContainText("NASTAVAK");
});

test("comparison separates two consecutive keystrokes in one paragraph", async ({ page }) => {
  const { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } = await import("../../../src/client/replay-record/replay-record-v4.fixture");
  const b = await buildRecordV4([[s => s.tr.insertText("A", 1), s => s.tr.insertText("B", 2)]]);
  const { path } = await serveReplay(page, "student", { workId: V4_DOCUMENT_ID, total: 2,
    record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
  await page.goto(path + "?promjena=2");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const pages = pop.getByRole("document");
  await expect(pages.first()).not.toContainText("AB");
  await expect(pages.last()).toContainText("AB");
  // The mark covers the whole word the keystroke changed, not the letter alone.
  await expect(pages.last().locator("ins")).toHaveText("AB");
});

test("comparison marks removed and new text on their own pages", async ({ page }) => {
  const { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } = await import("../../../src/client/replay-record/replay-record-v4.fixture");
  const b = await buildRecordV4([[s => s.tr.insertText("Prvo isto zadnje.", 1),
    s => s.tr.insertText("Novo isto drugo.", 1, s.doc.content.size - 1)]]);
  const { path } = await serveReplay(page, "teacher", { workId: V4_DOCUMENT_ID, total: 2,
    record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
  await page.goto(path + "?promjena=2");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const pages = pop.getByRole("document");
  // Against the start every word is new; nothing stood there to be removed.
  await expect(pages.first().locator('[data-diff="removed"]')).toHaveCount(0);
  // Each mark is numbered by the change that wrote it: the full stop is still the one of the first change.
  await expect(pages.last().locator('[data-diff="added"]')).toHaveText(["Novo isto drugo", "."]);
  await expect(pages.last()).toContainText("Sada, promjena 2");
});
