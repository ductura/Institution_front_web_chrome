import { expect, test, type Page } from "./fixtures/test";
import { openDraft, teacherPath as work } from "./fixtures/editor-draft";

const header = (page: Page) => page.locator("header[data-teacher-live]");
const tools = (page: Page) => page.getByRole("group", { name: "Alati za čitanje" });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });

async function openTeacher(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  const { writes: mutations } = await openDraft(page, "teacher");
  await expect(page.locator("[data-work-scroll]")).toContainText("Na kraju, ogledni odlomak teksta rada.");
  return async () => {
    await expect(page).toHaveURL(work);
    await expect(page.locator('[contenteditable="true"], [aria-label="Pregled predanog rada"]')).toHaveCount(0);
    await expect(page.locator('[data-teacher-work-links] a[href$="/predaja"], [data-teacher-work-links] a[href$="/pregled"]')).toHaveCount(0);
    expect(mutations).toEqual([]);
  };
}

test("teacher draft: touch targets for the course link, actions and focus survive rotation", async ({ page }) => {
  const verify = await openTeacher(page, 320);
  const back = header(page).getByRole("link", { name: /^Ductura:/ });
  const focus = tools(page).locator('button[data-tool="focus"]');
  const actions = header(page).locator('button[aria-haspopup="dialog"], button[data-student-switch]');
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [921, 768], [1024, 768]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => back.or(focus).or(actions).evaluateAll(controls =>
      controls.length === 5 && controls.every(el => {
        const r = el.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth
          && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      })), { message: `44px touch targets at ${width}px` }).toBe(true);
    await expect.poll(() => header(page).evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await verify();
});

for (const width of [1440, 320]) {
  test(`teacher draft: reading, history, voice, focus and side panels at ${width}px`, async ({ page }) => {
    // Exercise the no-local-voice path without invoking an operating system voice.
    await page.addInitScript(() => Object.defineProperty(window, "speechSynthesis", { value: undefined }));
    const verify = await openTeacher(page, width);
    const row = tools(page);
    const button = (name: string) => row.getByRole("button", { name, exact: true });
    const main = page.locator("[data-work-scroll] [style*='zoom']").first();
    if (width === 320) {
      const size = row.getByRole("combobox", { name: "Veličina teksta" });
      await size.selectOption("120");
      await expect(main).toHaveCSS("zoom", "1.2");
      await size.selectOption("100");
    } else {
      await button("Povećaj tekst").click();
      await expect(main).toHaveCSS("zoom", "1.1");
      await button("Smanji tekst").click();
      await button("Smanji tekst").click();
      await expect(main).toHaveCSS("zoom", "0.9");
      await button("Vrati na 100 %").click();
    }
    await expect(main).toHaveCSS("zoom", "1");
    await button("Povijest rada").click();
    const history = dialog(page, "Povijest rada");
    await expect(history.getByRole("link", { name: "Reprodukcija", exact: true })).toHaveAttribute("href", work + "/reprodukcija");
    await history.getByRole("button", { name: "Sesije pisanja" }).click();
    await expect(history).toBeHidden();
    await expect(page.locator("#sazetak-procesa:visible")).toBeVisible();
    if (width === 320) await page.keyboard.press("Escape");
    await button("Čitaj naglas").click();
    const voice = dialog(page, "Čitanje naglas");
    await expect(voice).toContainText("lokalni hrvatski glas");
    await voice.getByRole("button", { name: "Zatvori" }).click();
    const focus = row.locator('[data-tool="focus"]');
    await focus.click();
    await expect(focus).toHaveAttribute("data-focus-on", "");
    await focus.click();
    await expect(focus).not.toHaveAttribute("data-focus-on", "");
    for (const side of ["left", "right"]) {
      const toggle = page.locator(`[data-side-toggle="${side}"]:visible`);
      await expect(toggle).toHaveAttribute("aria-expanded", width === 320 ? "false" : "true");
      await toggle.click();
      if (width === 320) {
        const drawer = page.locator(`dialog[data-drawer-side="${side}"]`);
        await expect(drawer).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(drawer).toBeHidden();
      } else {
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await toggle.click();
      }
    }
    await verify();
  });

  test(`teacher draft: plan, student preview and private comment at ${width}px`, async ({ page }) => {
    const verify = await openTeacher(page, width);
    const bar = header(page);
    if (width === 1440) {
      await expect(bar.getByRole("button", { name: "Pisanje" })).toBeDisabled();
      await bar.getByRole("button", { name: "Provjera" }).click();
      await expect(bar.getByRole("button", { name: "Provjera" })).toHaveAttribute("aria-current", "page");
      await bar.getByRole("button", { name: "Čitanje" }).click();
      await expect(bar.getByRole("button", { name: "Čitanje" })).toHaveAttribute("aria-current", "page");
    }
    const preview = bar.getByRole("button", { name: "Student", exact: true });
    await preview.click();
    await expect(preview).toHaveAttribute("aria-pressed", "true");
    await expect(tools(page)).toHaveCount(0);
    await verify();
    await preview.click();
    await expect(tools(page)).toBeVisible();
    await bar.getByRole("button", { name: /^Plan dorade 2$/ }).click();
    const plan = dialog(page, "Plan dorade");
    const note = "Razjasni argument u zaključku.";
    await plan.getByLabel("Poruka uz plan").fill(note);
    await plan.getByRole("button", { name: "Pregled za studenta" }).click();
    const student = dialog(page, "Pregled za studenta");
    await expect(student).toContainText(note);
    await student.getByRole("button", { name: "Uredi", exact: true }).click();
    await expect(plan.getByLabel("Poruka uz plan")).toHaveValue(note);
    await page.keyboard.press("Escape");
    await expect(plan).toBeHidden();
    await tools(page).getByRole("button", { name: "Dodaj komentar" }).click();
    const comment = dialog(page, "Novi komentar");
    await comment.getByLabel("Komentar za studenta").fill(note);
    await comment.getByRole("button", { name: "Sačuvaj skicu" }).click();
    await expect(comment).toBeHidden();
    await verify();
  });

  test(`teacher draft: open Studio deliberately and search the live text at ${width}px`, async ({ page }) => {
    const verify = await openTeacher(page, width);
    await expect(dialog(page, "Studio")).toHaveCount(0);
    await header(page).getByRole("button", { name: "Studio", exact: true }).click();
    const studio = page.frameLocator('iframe[title="Ductura Studio"]');
    await studio.getByRole("button", { name: "Nastavnik", exact: true }).click();
    await studio.getByRole("button", { name: "Alati aplikacije" }).click();
    const directory = dialog(page, "Studio");
    await expect(directory.getByRole("link", { name: "Reprodukcija", exact: true })).toHaveAttribute("href", work + "/reprodukcija?iz=studio");
    // All review tabs, including the declaration and origin map, share /pregled.
    await expect(directory.locator('a[href*="/pregled"], a[href$="/predaja"], a[href$="/usporedba"]')).toHaveCount(0);
    for (const name of ["Pregled rada", "Izjava", "Podrijetlo teksta"])
      await expect(directory.getByRole("link", { name, exact: true })).toHaveCount(0);
    await directory.getByText("U radu", { exact: true }).click();
    await expect(directory.locator("a[data-studio-item]")).toHaveCount(0);
    const find = directory.getByRole("searchbox", { name: "Pretraži sve alate" });
    await find.fill("Pronađi u radu");
    await find.press("Enter");
    const search = dialog(page, "Pronađi u radu");
    await search.getByRole("searchbox").fill("odlomak");
    await expect(search.locator("mark")).toHaveText("odlomak");
    await search.getByRole("searchbox").press("Enter");
    await expect(search).toBeHidden();
    await verify();
  });
}
