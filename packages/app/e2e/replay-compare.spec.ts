import type { Locator } from "@playwright/test";

import { test, expect } from "./fixtures/test";
import { interruptedReplay, interruptedAfterSubmit, startsLaterAfterSubmit, annotatedReplay, FIRST_PART, OWN_TEXT, SECOND_PART, serveReplay } from "./fixtures/replay-annotations";

/** The words of a page of the comparison without the line at its head ("Predana verzija 1"), which is not the work's text. */
const body = (page: Locator) => page.locator("[data-node-id]").evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText).join(""));
const added = (page: Locator) => page.locator('[data-diff="added"]').evaluateAll((els) => els.map((el) => el.textContent).join(""));
const removed = (page: Locator) => page.locator('[data-diff="removed"]').evaluateAll((els) => els.map((el) => el.textContent));

for (const role of ["student", "teacher"] as const) {
  test(role + " compares with the submitted version, holds one and lets it go, and resumes from the same step", async ({ page }) => {
    // Versions 1 and 2 were submitted after the first and the second part of the record; the third part is still being written.
    const { path } = await serveReplay(page, role, await annotatedReplay(), "valid", [1, 2]);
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
    // The left page is the version submitted before this change, the right one the change shown, each headed by its line.
    await expect(pages.first().locator("[data-caption]")).toHaveText("Predana verzija 1");
    await expect(pages.last().locator("[data-caption]")).toHaveText("Sada, promjena 2");
    await expect.poll(() => body(pages.first())).toBe(OWN_TEXT);
    await expect.poll(() => body(pages.last())).toBe(OWN_TEXT + FIRST_PART);
    await expect(pop.getByText("Isto", { exact: true })).toHaveCount(0);
    // The bar of the old comparison is gone, and so is the key; the screen reader is told which page is which.
    await expect(pop.getByText("Uklonjeno", { exact: true })).toHaveCount(0);
    await expect(pages.first()).toContainText("Na lijevoj stranici je uklonjeno precrtano");
    const keep = async (word: "Zadrži" | "Otpusti") => {
      await pop.getByRole("button", { name: "Postavke", exact: true }).click();
      await pop.getByRole("button", { name: "Ostalo, Otvori", exact: true }).click();
      await pop.getByRole("button", { name: "Verzija za usporedbu, " + word, exact: true }).click();
    };
    await keep("Zadrži");
    await slider.press("ArrowRight");
    await slider.press("ArrowRight");
    // Step 4: version 2 was submitted at step 3, but the held version 1 stays on the left and the marks count from it.
    await expect.poll(() => body(pages.first())).toBe(OWN_TEXT);
    await expect.poll(() => added(pages.last())).toBe(FIRST_PART + SECOND_PART + " Završni vlastiti unos.");
    await keep("Otpusti");
    await expect(pages.first().locator("[data-caption]")).toHaveText("Predana verzija 2");
    await expect.poll(() => body(pages.first())).toBe(OWN_TEXT + FIRST_PART + SECOND_PART);
    await expect.poll(() => added(pages.last())).toBe(" Završni vlastiti unos.");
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
    await slider.press("Home");
    await toggle.click();
    // The first change: nothing was submitted before it, so the left page is the start.
    await expect(pages.first().locator("[data-caption]")).toHaveText("Početak");
    await expect.poll(() => body(pages.first())).toBe("");
    await expect.poll(() => body(pages.last())).toBe(OWN_TEXT);
    await slider.press("ArrowRight");
    await expect(pages.first().locator("[data-caption]")).toHaveText("Predana verzija 1");
    await expect.poll(() => body(pages.first())).toBe(OWN_TEXT);
    await expect.poll(() => body(pages.last())).toBe(OWN_TEXT + FIRST_PART);
  });
}

test("comparison uses the verified restored document after a recording gap", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", interruptedReplay());
  await page.goto(path + "?promjena=2");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const pages = pop.getByRole("document");
  // Nothing was submitted: the left page is the start, the right one reads the restored document and what came after it.
  await expect(pages.first().locator("[data-caption]")).toHaveText("Početak zapisa");
  await expect.poll(() => body(pages.first())).toBe(START_TEXT);
  await expect.poll(() => body(pages.last())).toBe("NASTAVAK OBNOVLJENO " + START_TEXT);
  await expect(pages.last()).not.toContainText("PRVO");
});

const START_TEXT = "Odlomak A lorem.Odlomak BOdlomak C ipsum.";

test("comparison with a version submitted after a break in a record that starts at the work's start shows its verified restored text on the left", async ({ page }) => {
  // One version, submitted at the end of the second segment (the one that resumes from the checkpoint): it is the first attempt.
  const { path } = await serveReplay(page, "teacher", interruptedAfterSubmit(), "valid", [2]);
  await page.goto(path + "?promjena=3");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const pages = pop.getByRole("document");
  await expect(pages.first().locator("[data-caption]")).toHaveText("Predana verzija 1");
  await expect.poll(() => body(pages.first())).toBe("NASTAVAK OBNOVLJENO ");
  await expect(pages.first()).not.toContainText("PRVO");
  await expect.poll(() => body(pages.last())).toBe("KRAJ NASTAVAK OBNOVLJENO ");
  await expect.poll(() => added(pages.last())).toBe("KRAJ ");
});

test("comparison in a record that starts later than the work says so on the left page and does not guess a version", async ({ page }) => {
  // The record begins after revision zero, so a revision cannot be placed in it: the reader names no submitted version (see submissionSteps).
  const { path } = await serveReplay(page, "teacher", startsLaterAfterSubmit(), "valid", [2]);
  await page.goto(path + "?promjena=3");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const pages = pop.getByRole("document");
  await expect(pages.first().locator("[data-caption]")).toHaveText("Početak zapisa");
  await expect.poll(() => body(pages.first())).toBe(START_TEXT);
  await expect.poll(() => body(pages.last())).toBe("KRAJ NASTAVAK OBNOVLJENO " + START_TEXT);
});
test("comparison separates two consecutive keystrokes in one paragraph", async ({ page }) => {
  const { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } = await import("../../../src/client/replay-record/replay-record-v4.fixture");
  const b = await buildRecordV4([[s => s.tr.insertText("A", 1)], [s => s.tr.insertText("B", 2)]]);
  const { path } = await serveReplay(page, "student", { workId: V4_DOCUMENT_ID, total: 2,
    record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } }, "valid", [1]);
  await page.goto(path + "?promjena=2");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const pages = pop.getByRole("document");
  await expect.poll(() => body(pages.first())).toBe("A");
  await expect.poll(() => body(pages.last())).toBe("AB");
  // The first letter is already in the submitted version: only the new one is marked.
  await expect(pages.last().locator('[data-diff="added"]')).toHaveText("B");
});

test("comparison marks removed and new text on their own pages", async ({ page }) => {
  const { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } = await import("../../../src/client/replay-record/replay-record-v4.fixture");
  const b = await buildRecordV4([[s => s.tr.insertText("Prvo isto zadnje.", 1)],
    [s => s.tr.insertText("Novo isto drugo.", 1, s.doc.content.size - 1)]]);
  const { path } = await serveReplay(page, "teacher", { workId: V4_DOCUMENT_ID, total: 2,
    record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } }, "valid", [1]);
  await page.goto(path + "?promjena=2");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const pages = pop.getByRole("document");
  await expect.poll(() => removed(pages.first())).toEqual(["Prvo", "zadnje"]);
  await expect(pages.last().locator('[data-diff="added"]')).toHaveText(["Novo", "drugo"]);
  await expect.poll(() => body(pages.last())).toBe("Novo isto drugo.");
  await expect.poll(() => body(pages.first())).toBe("Prvo isto zadnje.");
});
