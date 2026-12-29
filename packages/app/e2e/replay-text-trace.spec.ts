// R-42, R-43 and R-54 in the replay window: a few questions to a change, the work without one insertion, and only what stayed or
// was discarded. By keyboard, at 1440 and 360 px, in both themes, for the student and the teacher. Invented text only.
import { axe, setTheme } from "./a11y/check";
import { serveReplay, serveSubmittedReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit } from "../../../src/client/replay-record/replay-record-v4.fixture";

const SHOTS = process.env.TRACE_SHOTS;
const INSERT = " Zalijepljena bilješka o oglednoj anketi među građanima.";

// Keep the full keyboard flow in each theme. The twelve axe scans together can exceed a single test's budget.
for (const [role, width] of [["student", 360], ["teacher", 1440]] as const) for (const theme of ["dark", "light"] as const) {
  test(`${role} finds a change by questions, reads the work without an insertion and replays what stayed, ${width} px, ${theme}`, async ({ page }, info) => {
    const end = (text: string): V4Edit => (s) => s.tr.insertText(text, s.doc.content.size - 1);
    const b = await buildRecordV4([[
      end("Mediji oblikuju javnu raspravu."), end(" Odbačena misao."),
      s => s.tr.delete(s.doc.content.size - 17, s.doc.content.size - 1),
      end(INSERT), end(" Istraživanje to potvrđuje."), end(" Zaključak slijedi."),
    ]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 6,
      record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    await page.goto(path + "?promjena=6");
    const pop = page.locator("[data-rp-window]");
    const check = async (name: string) => {
      await setTheme(page, theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await axe(page, info, `${name}-${width}-${theme}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
    };
    const openParagraph = async () => {
      await pop.locator("[data-open-paragraph]").first().focus();
      await page.keyboard.press("Enter");
      return pop.locator("#rp-paragraph");
    };

    let dialog = await openParagraph();
    await dialog.getByRole("button", { name: "Pronađi trenutak promjene" }).focus();
    await page.keyboard.press("Enter");
    await check("r42-odabir");
    await dialog.getByRole("button", { name: "Suzi izbor" }).press("Enter");
    await check("r42-pitanje");
    while (await dialog.locator("[data-state]").count() > 0) {
      const there = (await dialog.locator("[data-state]").textContent())!.includes("anketi");
      await dialog.getByRole("button", { name: there ? "Već je tu" : "Još nije tu" }).press("Enter");
    }
    await expect(dialog.getByRole("status")).toContainText("Pojavilo se u promjeni 4.");
    await check("r42-nalaz");
    await dialog.getByRole("button", { name: "Prikaži promjenu 4 u radu" }).press("Enter");
    await expect(pop.locator("dialog")).toHaveCount(0);

    dialog = await openParagraph();
    await dialog.getByRole("button", { name: "Rad bez jednog umetka" }).press("Enter");
    await dialog.getByRole("button", { name: /^Promjena 4: / }).press("Enter");
    const imagined = pop.locator("[data-imagined]");
    await expect(imagined).toContainText("Zamišljeni prikaz bez umetka iz promjene 4.");
    await expect(pop.getByRole("document")).toContainText("Mediji oblikuju javnu raspravu.");
    await expect(pop.getByRole("document")).not.toContainText("anketi");
    await expect(imagined.getByRole("button")).toBeFocused();
    await check("r43-bez-umetka");
    const sheet = pop.getByRole("region", { name: /Zamišljeni prikaz bez umetka iz promjene 4/ });
    for (const key of ["Home", "End", "Space"]) {
      await sheet.press(key);
      await expect(imagined).toBeVisible();
      await expect(sheet).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(pop.locator("dialog")).toHaveCount(0);
    await expect(pop.getByRole("document")).toContainText("anketi");

    await expect(imagined).toHaveCount(0);
    dialog = await openParagraph();
    await dialog.getByRole("button", { name: "Označi dva mjesta na traci" }).press("Enter");
    const hunt = pop.locator("[data-hunt]");
    await hunt.getByRole("button", { name: "Ovdje je već drukčiji" }).press("Enter");
    const track = pop.getByLabel("Položaj u zapisu");
    await track.press("Home");
    await hunt.getByRole("button", { name: "Ovdje je još takav" }).press("Enter");
    await check("r42-traka");
    for (let step = 0; step < 3 && await hunt.getByRole("button", { name: "Ovdje je još takav" }).count(); step++) {
      const now = await pop.getByRole("document").innerText();
      await hunt.getByRole("button", { name: now.includes("anketi") ? "Ovdje je već drukčiji" : "Ovdje je još takav" }).press("Enter");
    }
    await expect(hunt.getByRole("status")).toContainText("tražena je promjena 4");
    await expect(hunt.getByRole("status")).toContainText("anketi");
    await check("r42-usporedba");
    await page.keyboard.press("Escape");
    await expect(hunt).toHaveCount(0);
    await expect(pop).toBeVisible();

    const scope = pop.locator("[data-rp-scope]");
    await scope.press("Enter");
    await check("r54-izbor");
    await pop.getByRole("button", { name: /^Ono što je odbačeno/ }).press("Enter");
    await expect(scope).toHaveText("Ono što je odbačeno");
    await expect(pop.getByRole("document")).toContainText("Odbačena misao.");
    await expect(pop.getByLabel("Položaj u zapisu")).toHaveAttribute("max", "1");
  });
}

test("practice follows the real sheet and a before view ends the hunt", async ({ page }) => {
  const end = (text: string): V4Edit => s => s.tr.insertText(text, s.doc.content.size - 1);
  const b = await buildRecordV4([[end("Mediji oblikuju javnu raspravu."), end(INSERT)]]);
  const { path } = await serveSubmittedReplay(page, { workId: V4_DOCUMENT_ID, total: 2,
    record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } }, 2);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(path + "&promjena=2");
  const pop = page.locator("[data-rp-window]");
  const practice = pop.getByRole("button", { name: "Vježbaj od ovog trenutka" });
  await expect(practice).toBeVisible();
  const paragraph = pop.locator("[data-open-paragraph]").first();
  const dialog = pop.locator("#rp-paragraph");
  await paragraph.press("Enter");
  await dialog.getByRole("button", { name: "Rad bez jednog umetka" }).press("Enter");
  await dialog.getByRole("button", { name: /^Promjena 2: / }).press("Enter");
  await expect(pop.locator("[data-imagined]")).toBeVisible();
  await expect(practice).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(practice).toBeVisible();

  await paragraph.press("Enter");
  await dialog.getByRole("button", { name: "Označi dva mjesta na traci" }).press("Enter");
  await expect(pop.locator("[data-hunt]")).toBeVisible();
  await pop.getByRole("button", { name: "Prikaži stanje prije ove promjene" }).press("Enter");
  await expect(pop.getByRole("document")).not.toContainText("anketi");
  await expect(pop.locator("[data-hunt]")).toHaveCount(0);
});

test("End on the focused slider after widening the replay updates the sheet and spoken position", async ({ page }) => {
  const b = await buildRecordV4([[s => s.tr.insertText("Uvod", 1)], [s => s.tr.delete(1, 5)], [s => s.tr.insertText("Uvod!", 1)]]);
  const { path } = await serveReplay(page, "student", { workId: V4_DOCUMENT_ID, total: 3,
    record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(path + "?promjena=3");
  const pop = page.locator("[data-rp-window]");
  const sheet = pop.getByRole("document");
  const scope = pop.locator("[data-rp-scope]");
  const slider = pop.getByLabel("Položaj u zapisu");
  await expect(sheet).toContainText("Uvod!");
  await scope.press("Enter");
  await pop.getByRole("button", { name: /^Ono što je odbačeno/ }).press("Enter");
  await expect(slider).toHaveAttribute("max", "1");
  await expect(sheet).not.toContainText("!");
  await scope.press("Enter");
  await pop.getByRole("button", { name: "Cijeli rad", exact: true }).press("Enter");
  await expect(slider).toHaveAttribute("max", "3");
  await expect(slider).toHaveValue("1");
  await slider.press("End");
  await expect(slider).toBeFocused();
  await expect(slider).toHaveValue("3");
  await expect(slider).toHaveAttribute("aria-valuetext", /^Promjena 3 od 3/);
  await expect(sheet).toContainText("Uvod!");
});
