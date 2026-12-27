// NASTANAK-PREGLED (Daniel 24. 12. 2026.): "Kako je rad nastao" as one picture, the same for the teacher ("Sažetak procesa")
// and the student. The kinds come from the real record, read and verified on the page. Everything is invented.
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { openOverview } from "./fixtures/work-overview-page";

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`every session is one column in the replay's kinds, and a chosen one gives its figures (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const region = await openOverview(page);
    const columns = region.getByRole("group", { name: "Sesije pisanja" }).getByRole("button");
    await expect(columns).toHaveCount(11);
    // Whose work it is stands once, as text, at every width: in the bar, on a phone under the title.
    await expect(page.getByText(/^Student Ogledni, Seminarski rad/)).toBeVisible();
    // Every column stands whole inside the chart, the last one too.
    expect(await region.getByRole("group", { name: "Sesije pisanja" }).evaluate((group) => group.scrollWidth - group.clientWidth)).toBe(0);
    const edges = await columns.last().evaluate((column) => [...column.querySelectorAll("i")].map((i) => i.getBoundingClientRect().right - column.getBoundingClientRect().right));
    expect(Math.max(...edges)).toBeLessThanOrEqual(0);
    await expect(columns.nth(3)).toHaveAccessibleName(/^Sesija 4 od 11, Zalijepljeno 2\. 11\., 1 h 45 min, Upisano 261, Izmijenjeno 30, Zalijepljeno 90, Obrisano 52$/);
    await expect(columns.nth(2)).toHaveAccessibleName(/Uvezeno 24\. 10\..*Drugi unos 110/);
    await expect(columns.nth(5)).toHaveAccessibleName(/, AI pomoćnik 9\. 11\.,/);
    await expect(columns.nth(7)).toHaveAccessibleName(/Prihvaćen prijedlog 1/);
    await expect(columns.nth(9)).toHaveAccessibleName(/, Vraćena verzija 24\. 11\.,/);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await settle(page);
      await region.screenshot({ path: info.outputPath(`pregled-${width}-${theme}.png`) });
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: info.outputPath(`zaslon-${width}-${theme}.png`) });
      await page.screenshot({ path: info.outputPath(`stranica-${width}-${theme}.png`), fullPage: true });
      await axe(page, info, `pregled-${width}-${theme}`);
    }
    await columns.nth(3).focus();
    await page.keyboard.press("Enter");
    await expect(columns.nth(3)).toHaveAttribute("aria-pressed", "true");
    // No surface behind the chosen session; the ring of the keyboard stays.
    await expect(columns.nth(3)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(columns.nth(3)).toHaveCSS("outline-style", "solid");
    await expect(region.getByRole("heading", { name: "Sesija 4 od 11" })).toBeVisible();
    await expect(region.locator('[data-kind="paste"]').filter({ hasText: "+" })).toHaveText("Zalijepljeno+90");
    await expect(region.getByRole("link", { name: "Pokreni ovu sesiju" })).toHaveAttribute("href", /reprodukcija\?iz=summary&promjena=[1-9]\d*&odsesije=2026-11-02T18%3A00%3A00\.000Z$/);
    // A chosen session names only the kinds it has; the rest of its figures stand behind one line.
    await expect(region.getByText("+0")).toHaveCount(0);
    await expect(region.getByRole("listitem").filter({ hasText: "Vraćena verzija" })).toHaveCount(0);
    await settle(page);
    await region.screenshot({ path: info.outputPath(`pregled-${width}-odabrana.png`) });
    await region.getByText("Više o sesiji", { exact: true }).click();
    await expect(region.getByText(/^Pauza prije sesije|^Zalijepljeno: 2\. 11\. 2026\./).first()).toBeVisible();
    await axe(page, info, `pregled-${width}-odabrana`);
    const origin = page.getByRole("region", { name: "Odakle je tekst" });
    await expect(origin.getByRole("link")).toHaveCount(6);
    await expect(origin.getByRole("link", { name: /^2\. Teorijski okvir 485 riječi, Zalijepljeno u 1 odlomku$/ })).toHaveAttribute("href", /iz=summary&odlomak=44444444-/);
    // "Važna mjesta": grouped by session, each place under its number and date; a note stands under its own day.
    const talk = page.getByRole("region", { name: "Važna mjesta" });
    await expect(talk.getByRole("heading", { level: 3 })).toHaveText(["Sesija 324. 10.", "Sesija 42. 11.", "Sesija 69. 11.", "Sesija 922. 11.", "26. 11."]);
    await expect(talk.getByRole("listitem")).toHaveText([
      "UvozUvezena datotekaPotraži sesiju →",
      "LijepljenjeZalijepljeno 1170 znakovaPrikaži mjesto u radu →",
      "PomoćnikTekst iz AI pomoćnikaPotraži sesiju →",
      "LijepljenjeZalijepljeno 900 znakovaPotraži sesiju →",
      /U uvodu su bilješke s predavanja\.”$/]);
    await expect(page.getByRole("list", { name: "Pokazatelji rada" }).getByRole("listitem")).toHaveText([/^2\.030riječi, traži se 1\.500 do 2\.500$/, /^12 h 45 minpisanja, 11 sesija$/, /^12 od 14/, /oblik rada, Lekta$/, /^Cjelovit/]);
    await page.getByText("Svi podaci", { exact: true }).click();
    await page.getByText("Udio rada", { exact: true }).first().click();
    await expect(page.getByText("Umetnuto iz pomoćnika, 20", { exact: false })).toBeVisible();
    await axe(page, info, `pregled-${width}-udio`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    // The replay opens at the first change of that session, though its own sessions are openings of the work, and leads back to it.
    // "Važna mjesta" leads to the paste itself, not to the start of its session; what the record does not name stays at its minute.
    const lines = page.getByRole("region", { name: "Važna mjesta" }).getByRole("link");
    const paste = await lines.nth(1).getAttribute("href");
    expect(paste).toMatch(/reprodukcija\?iz=summary&promjena=[1-9]\d*$/);
    await expect(lines.first()).toHaveAttribute("href", /&mjesto=2026-10-24T/);
    await expect(lines.nth(3)).toHaveAttribute("href", /&mjesto=2026-11-22T/);
    const link = await region.getByRole("link", { name: "Pokreni ovu sesiju" }).getAttribute("href");
    await page.goto(link!);
    await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toHaveValue(/promjena=(\d+)/.exec(link!)![1]!);
    await expect(page.locator('a[href$="/sazetak?sesija=2026-11-02T18%3A00%3A00.000Z#odabrana-sesija"]').last()).toBeAttached();
    await page.goto(paste!);
    await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toHaveValue(/promjena=(\d+)/.exec(paste!)![1]!);
    await expect(page.locator('[data-rp-window] button[aria-current="step"]').first()).toContainText("Lijepljenje");
  });
}
