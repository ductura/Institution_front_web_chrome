import AxeBuilder from "@axe-core/playwright";
import type { Locator } from "@playwright/test";
import { test, expect } from "./fixtures/test";
import { interruptedReplay, notReceivedReplay, annotatedReplay, FIRST_PART, OWN_TEXT, SECOND_PART, serveReplay } from "./fixtures/replay-annotations";

/** The version under comparison is held and let go from the settings, as on every width. */
async function keep(pop: Locator, word: "Zadrži" | "Otpusti") {
  await pop.getByRole("button", { name: "Postavke", exact: true }).click();
  await pop.getByRole("button", { name: "Ostalo, Otvori", exact: true }).click();
  await pop.getByRole("button", { name: "Verzija za usporedbu, " + word, exact: true }).click();
}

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
    await keep(pop, "Zadrži");
    await slider.press("ArrowRight");
    const added = pages.last().locator('[data-diff="added"]');
    await expect.poll(() => added.evaluateAll(els => els.map(el => el.textContent).join(""))).toContain(SECOND_PART.trim());
    await keep(pop, "Otpusti");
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

/** Two chapters over three sessions; the second session adds to the first chapter, and writes and deletes a word. */
async function chapterReplay() {
  const { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } = await import("../../../src/client/replay-record/replay-record-v4.fixture");
  type Step = Extract<Parameters<typeof buildRecordV4>[0][number][number], (...args: never[]) => unknown>;
  const id = (n: number) => "cccccccc-cccc-4ccc-8ccc-00000000000" + n;
  const append = (text: string): Step => s => s.tr.insertText(text, s.doc.content.size - 1);
  const next = (n: number, heading: boolean): Step => s => s.tr.split(s.doc.content.size - 1, 1, [heading
    ? { type: s.schema.nodes.heading!, attrs: { level: 1, nodeId: id(n) } } : { type: s.schema.nodes.paragraph!, attrs: { nodeId: id(n) } }]);
  const endOfFirstChapter: (s: Parameters<Step>[0]) => number = s => s.doc.child(0).nodeSize + s.doc.child(1).nodeSize - 1;
  const b = await buildRecordV4([
    [append("Uvod"), s => s.tr.setBlockType(1, 1, s.schema.nodes.heading!, { nodeId: s.doc.firstChild!.attrs.nodeId, level: 1 }),
      next(1, false), append("Rečenica uvoda. ".repeat(160) + "Kraj uvoda."), next(2, true), append("Metode"), next(3, false), append("Opis metoda. ".repeat(160))],
    [s => s.tr.insertText(" Dopuna.", endOfFirstChapter(s)), append("privremeno"),
      s => s.tr.delete(s.doc.content.size - 11, s.doc.content.size - 1)],
    [append("Kasnije.")],
  ]);
  return { workId: V4_DOCUMENT_ID, total: 15, record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } };
}

for (const role of ["student", "teacher"] as const) {
  test(role + " compares the ends of two sessions by chapter", async ({ page }) => {
    const { path } = await serveReplay(page, role, await chapterReplay());
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path + "?promjena=15");
    const pop = page.locator("[data-rp-window]");
    await pop.getByRole("button", { name: "Usporedi verzije" }).click();
    const pages = pop.getByRole("document");
    const controls = pop.getByRole("group", { name: "Izbor usporedbe" });
    const second = controls.getByLabel("Druga verzija");
    await expect(second).toHaveValue("3");
    await controls.getByLabel("Prva verzija").selectOption("1");
    await second.selectOption("2");
    await expect(pop.getByText("Stanje na kraju sesije 1", { exact: true })).toBeVisible();
    await expect(pop.getByText("Stanje na kraju sesije 2", { exact: true })).toBeVisible();
    await expect(controls.getByRole("status")).toHaveText("Dodano znakova: 8. Uklonjeno: 0.");
    await expect(controls).toContainText("dodano pa obrisano, ovdje se ne vidi");
    await expect(pages.first()).not.toContainText("Dopuna.");
    await expect(pages.last().locator("[data-diff]").first()).toBeInViewport({ ratio: 1 });
    await expect(pages.first().getByText(/Kraj uvoda\./)).toBeInViewport();
    await expect(pages.last()).not.toContainText(/privremeno|Kasnije/, { useInnerText: true });

    const axe = await new AxeBuilder({ page }).include('[role="group"][aria-label="Izbor usporedbe"]').analyze();
    expect(axe.violations.map(v => v.id)).toEqual([]);

    const chapter = controls.getByRole("combobox", { name: "Poglavlje", exact: true });
    await chapter.selectOption({ label: "Metode" });
    await expect(controls.getByRole("status")).toHaveText("Nema razlike.");
    const heights = () => pages.evaluateAll(els => els.map(el => {
      const heading = [...el.querySelectorAll("[data-node-id]")].find(b => b.textContent === "Metode")!;
      let view = el.parentElement!;
      while (view.scrollHeight <= view.clientHeight + 1 || getComputedStyle(view).overflowY === "visible") view = view.parentElement!;
      return heading.getBoundingClientRect().top - view.getBoundingClientRect().top;
    }));
    await expect.poll(async () => { const [a, b] = await heights(); return Math.abs(a! - b!); }).toBeLessThan(3);
    await expect(pages.last().getByText("Metode", { exact: true })).toBeInViewport();

    await controls.getByLabel("Samo poglavlja s razlikom").check();
    await expect(chapter).toHaveValue("");
    await expect(pages.first()).not.toContainText("Opis metoda.");
    await expect(pages.last()).not.toContainText("Opis metoda.");
    await expect(pages.last()).toContainText("Dopuna.");
    await expect(chapter.locator("option")).toHaveText(["Cijeli rad", "Uvod"]);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(() => pop.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
    }
    await keep(pop, "Otpusti");
    await expect(controls.getByLabel("Prva verzija")).toHaveValue("");
  });
}

test("comparison names a reversed order and returns to the place it was opened from", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await chapterReplay());
  await page.goto(path + "?promjena=15");
  const pop = page.locator("[data-rp-window]");
  // The link names the record's own step; three of its fifteen only give a paragraph its identifier and are shown with the change before.
  const place = pop.getByRole("slider", { name: "Položaj u zapisu" });
  await expect(place).toHaveAttribute("aria-valuetext", /^Promjena 12 od 12,/);
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const controls = pop.getByRole("group", { name: "Izbor usporedbe" });
  await controls.getByLabel("Prva verzija").selectOption("2");
  await expect(controls.getByRole("status")).not.toContainText("Prva je verzija kasnija od druge.");
  await controls.getByLabel("Druga verzija").selectOption("1");
  await expect(controls.getByRole("status")).toContainText("Prva je verzija kasnija od druge.");
  await expect(controls.getByRole("status")).toContainText("Dodano znakova: 0. Uklonjeno: 8.");
  await expect(place).not.toHaveAttribute("aria-valuetext", /^Promjena 12 od 12,/);
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  await expect(controls).toHaveCount(0);
  await expect(place).toHaveAttribute("aria-valuetext", /^Promjena 12 od 12,/);
});

test("comparison says when the record has a gap between the two versions", async ({ page }) => {
  const { path } = await serveReplay(page, "student", interruptedReplay());
  await page.goto(path + "?promjena=2");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  await pop.getByLabel("Prva verzija").selectOption("1");
  await expect(pop.getByRole("group", { name: "Izbor usporedbe" }).getByRole("status")).toContainText("Između ove dvije verzije je praznina u zapisu.");
});

test("keyboard users can read both scrollable versions without moving the replay", async ({ page }) => {
  const { path } = await serveReplay(page, "student", interruptedReplay("Dodatak za čitanje. ".repeat(20)));
  await page.setViewportSize({ width: 390, height: 736 });
  await page.goto(path + "?promjena=3");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  await pop.getByLabel("Prva verzija").selectOption("1");
  await pop.getByRole("checkbox", { name: "Samo poglavlja s razlikom" }).press("Tab");
  for (const session of [1, 2]) {
    const region = pop.getByRole("region", { name: "Stanje na kraju sesije " + session, exact: true });
    await expect(region).toBeFocused();
    const top = () => region.evaluate(el => el.scrollTop);
    await region.press("Home");
    await expect.poll(top).toBe(0);
    await region.press("PageDown");
    await expect.poll(top).toBeGreaterThan(0);
    await region.press("End");
    await expect.poll(() => region.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(2);
    await region.press("Home");
    await expect.poll(top).toBe(0);
    await expect(pop.getByLabel("Položaj u zapisu")).toHaveValue("3");
    await region.press("Tab");
  }
  await page.keyboard.press("Escape");
  await expect(pop).not.toBeVisible();
});

test("the comparison carries a browser report in either direction only across its boundary", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await notReceivedReplay());
  await page.goto(path + "?promjena=4");
  const pop = page.locator("[data-rp-window]");
  await pop.getByRole("button", { name: "Usporedi verzije" }).click();
  const status = pop.getByRole("group", { name: "Izbor usporedbe" }).getByRole("status");
  const report = "Preglednik je prijavio da dio koraka između ovih verzija nije zaprimljen.";
  await pop.getByLabel("Prva verzija").selectOption("1");
  await expect(status).toContainText(report);
  await expect(status).not.toContainText("praznina u zapisu");
  await pop.getByLabel("Prva verzija").selectOption("2");
  await expect(status).not.toContainText(report);
  await pop.getByLabel("Druga verzija").selectOption("1");
  await expect(status).toContainText(report);
  await expect(status).not.toContainText("praznina u zapisu");
});
