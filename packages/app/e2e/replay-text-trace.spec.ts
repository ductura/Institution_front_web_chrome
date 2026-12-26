// R-42, R-43 and R-54 in the replay window: a few questions to a change, the work without one insertion, and only what stayed or
// was discarded. By keyboard, at 1440 and 360 px, in both themes, for the student and the teacher. Invented text only.
import { axe, setTheme } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit } from "../../../src/client/replay-record/replay-record-v4.fixture";

const SHOTS = process.env.TRACE_SHOTS;
const INSERT = " Zalijepljena bilješka o oglednoj anketi među građanima.";

for (const [role, width] of [["student", 360], ["teacher", 1440]] as const) {
  test(`${role} finds a change by questions, reads the work without an insertion and replays what stayed, ${width} px`, async ({ page }, info) => {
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
      for (const theme of ["dark", "light"] as const) {
        await setTheme(page, theme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        await axe(page, info, `${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
      }
    };
    const openParagraph = async () => {
      await pop.locator("[data-open-paragraph]").first().focus();
      await page.keyboard.press("Enter");
      return pop.locator("#rp-paragraph");
    };

    let dialog = await openParagraph();
    await dialog.getByRole("button", { name: "Pronađi trenutak promjene" }).focus();
    await page.keyboard.press("Enter");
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
    const imagined = pop.getByRole("dialog", { name: "Rad bez umetka iz promjene 4" });
    await expect(imagined).toContainText("Zamišljeni prikaz.");
    await expect(imagined.getByRole("document")).toContainText("Mediji oblikuju javnu raspravu.");
    await expect(imagined.getByRole("document")).not.toContainText("anketi");
    await check("r43-bez-umetka");
    await page.keyboard.press("Escape");
    await expect(pop.locator("dialog")).toHaveCount(0);
    await expect(pop.getByRole("document")).toContainText("anketi");

    const scope = pop.locator("[data-rp-scope]");
    await scope.press("Enter");
    await check("r54-izbor");
    await pop.getByRole("button", { name: /^Ono što je odbačeno/ }).press("Enter");
    await expect(scope).toHaveText("Ono što je odbačeno");
    await expect(pop.getByRole("document")).toContainText("Odbačena misao.");
    await expect(pop.getByLabel("Položaj u zapisu")).toHaveAttribute("max", "1");
  });
}
