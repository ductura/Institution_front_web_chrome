// WEB-NUZ-SCENARIJI NZ-18 (NF-4), PG-15 (NF-5), MK-16 (NF-6): the VIZ "puno" teacher clicks
// through the course cards, the aggregate, the work and its review, and the mentorship, on the
// scenario's own server with no answer faked in the test (test-fakes/viz-nastavnik.ts,
// viz-mentorstvo.ts). Every person, course, text and identifier is invented.
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { generatedServer } from "./viz/server";

async function teacher(page: Page, potvrdeniRad = false) {
  const server = generatedServer("puno", { potvrdeniRad });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = server.answer("teacher", req.method(), new URL(req.url()).pathname, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

const main = (page: Page) => page.locator("main");
/** Follows a link by keyboard: focus, then Enter. */
async function follow(page: Page, name: string | RegExp, nth = 0) {
  const link = main(page).getByRole("link", { name }).nth(nth);
  await link.focus();
  await page.keyboard.press("Enter");
}

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`NZ-18: the course card names the role and the students, and opens the submitted work (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await teacher(page);
      // Daniel 9. 12.: "Moji kolegiji" lists compact cards; the course's own page holds its role, code and tasks.
      await page.goto("/aplikacija/nastavnik/moji-kolegiji");
      await page.getByText("Upravljanje kolegijima", { exact: true }).click();
      await page.getByRole("button", { name: "Proširi sve" }).click();
      await setTheme(page, theme);
      await main(page).getByRole("link", { name: /^Otvori kolegij: / }).first().click();
      await expect(page).toHaveURL(/\/nastavnik\/moji-kolegiji\/[^/]+$/);
      // The compact submissions panel keeps enrolment and role details under Više za kolegij.
      const more = main(page).getByText("Više za kolegij", { exact: true });
      await more.press("Enter");
      await expect(main(page).getByText("nositelj (Vi)").first()).toBeVisible();
      await expect(main(page).getByText("Vrijedi do 31. 12. 2026. u 23:59.").first()).toBeVisible();
      await more.press("Enter");
      // Daniel 8. 12.: each assignment is a task card; its facts and entries open in place behind the chevron, by keyboard.
      const chevrons = main(page).getByRole("button", { name: /^Pojedinosti zadatka: / });
      for (let i = 0; i < (await chevrons.count()); i++) {
        await chevrons.nth(i).focus();
        await page.keyboard.press("Enter");
        await expect(chevrons.nth(i)).toHaveAttribute("aria-expanded", "true");
      }
      await expect(main(page).getByText("Zbroj: predano 1, u pisanju 1.")).toBeVisible();
      await expect(main(page).getByText("Uloga nedostupno")).toHaveCount(0);
      // The course page came after the theme was set; its colours are measured once it has stopped fading in.
      await settle(page);
      await axe(page, info, `kolegiji-${width}-${theme}`);
      await follow(page, "Otvori rad");
      await expect(page).toHaveURL(new RegExp(`/nastavnik/rad/${PREDANI_RAD}$`));
      // The live text is read with its ETag: no "unavailable", the work's own words.
      await expect(main(page).getByText("Veza radi")).toBeVisible();
      await expect(main(page).getByText("Na kraju, ogledni odlomak teksta rada.")).toBeVisible();
      await expect(main(page).getByText(/Tekst rada trenutačno nije dostupan/)).toHaveCount(0);
      await axe(page, info, `rad-${width}-${theme}`);
    });

    test(`PG-15: the review names its course and task, and the interview shows the student's explanation (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await teacher(page, true);
      await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}/pregled`);
      await setTheme(page, theme);
      await expect(main(page).getByText("Kolegij A, zadatak „Lokalni mediji i izborna kampanja”").first()).toBeVisible();
      await expect(main(page).getByText(/nije dostupan, Naziv zadatka nije dostupan/)).toHaveCount(0);
      await expect(main(page).getByRole("link", { name: "Natrag na zadatak" })).toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${T1}/predaje`);
      await axe(page, info, `pregled-${width}-${theme}`);
      await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}/priprema-razgovora`);
      await setTheme(page, theme);
      await expect(main(page).getByText("Ogledno objašnjenje: odlomak je nastao nakon razgovora s mentorom.")).toBeVisible();
      await axe(page, info, `priprema-${width}-${theme}`);
    });

    test(`MK-16: the mentorship lists its own key dates and opens T1's work, the document the student writes (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await teacher(page);
      await page.goto("/aplikacija/nastavnik/radovi-uz-mentora");
      await page.getByText("Rokovi i termini", { exact: true }).click();
      await setTheme(page, theme);
      await expect(main(page).getByText("Rok predaje: 8. 11. 2026. u 23:59")).toBeVisible();
      await expect(main(page).getByText("Za ovo mentorstvo još nema rokova ni termina.")).toBeVisible();
      await axe(page, info, `mentorstva-${width}-${theme}`);
      await follow(page, "Otvori rad");
      await expect(page).toHaveURL(new RegExp(`/nastavnik/rad/${DOKUMENT_T1}$`));
      // ED-NASTAVNIK-ISTA-LJUSKA: a draft being written opens in the student's own frame (STUD-0): its bar keeps the student
      // and the work's kind for screen readers only, and the sheet shows the author above the text.
      await expect(main(page).locator("[data-teacher-live] header").getByText(/^Student A, /)).toBeAttached();
      await expect(main(page).getByText("Student A", { exact: true }).first()).toBeVisible();
      await expect(main(page).getByText(/^U pisanju/).first()).toBeVisible();
      await axe(page, info, `mentorski-rad-${width}-${theme}`);
    });
  }
}

test("NZ-18: the aggregate links each submitted work, and the extension lists the students by name", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await teacher(page);
  await page.goto("/aplikacija/nastavnik/zbirni-pregled");
  await page.getByRole("button", { name: "Proširi sve" }).click();
  await main(page).getByRole("button", { name: /Demo Kompost/ }).first().click();
  await expect(main(page).getByRole("link", { name: /Otvori rad: Demo Kompost/ }).first()).toHaveAttribute("href", `/aplikacija/nastavnik/rad/${PREDANI_RAD}`);
  await expect(main(page).getByRole("link", { name: "Produljenje" }).first()).toBeVisible();
  await axe(page, info, "zbirni");
  await page.goto(`/aplikacija/nastavnik/zadatak/${T1}/produljenje`);
  const extended = main(page).getByRole("list", { name: "Produljeni rokovi" }).getByRole("listitem").filter({ hasText: "Demo Kompost" }).filter({ hasText: "28. 12. 2026." });
  await expect(extended).toBeVisible();
  await settle(page);
  await axe(page, info, "produljenje");
});

test("MK-16: a slot is confirmed by keyboard, and the page records the server's answer for that slot", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await teacher(page);
  await page.goto(`/aplikacija/nastavnik/rad/${DOKUMENT_T1}/konzultacije`);
  await expect(main(page).getByText("Tema: Metoda istraživanja")).toBeVisible();
  const confirm = main(page).getByRole("button", { name: "Potvrdi", exact: true });
  await confirm.focus();
  await page.keyboard.press("Enter");
  await expect(main(page).getByText(/Nije poznato je li promjena zabilježena/)).toHaveCount(0);
  await expect(confirm).toHaveCount(0);
  await expect(main(page).getByText(/potvrđen/i).first()).toBeVisible();
  await axe(page, info, "termin-potvrden");
});

test("MK-16: a live draft keeps replay and a way out of student preview across phone rotation", async ({ page }) => {
  await teacher(page);
  await page.setViewportSize({ width: 844, height: 390 });
  const path = `/aplikacija/nastavnik/rad/${DOKUMENT_T1}`;
  await page.goto(path);
  const bar = page.locator("header[data-teacher-live][data-one-bar]");
  const preview = bar.getByRole("button", { name: "Student", exact: true });
  const replay = bar.getByRole("link", { name: "Reprodukcija" });
  await preview.click();
  await expect(preview).toHaveAttribute("aria-pressed", "true");
  for (const width of [641, 640, 390, 380, 320, 844]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 844 });
    for (const control of [preview, replay, bar.getByRole("button", { name: "Studio" }), bar.getByRole("button", { name: /^Plan dorade/ })]) {
      await expect(control).toBeInViewport({ ratio: 0.99 });
    }
    await expect(replay).toHaveAttribute("href", new RegExp(`${DOKUMENT_T1}/reprodukcija`));
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await preview.click();
  await expect(preview).toHaveAttribute("aria-pressed", "false");
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
});
