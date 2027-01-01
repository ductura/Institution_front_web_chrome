// NASTANAK-PREGLED (Daniel 24. 12. 2026.): "Kako je rad nastao" as one picture, the same for the teacher ("Sažetak procesa")
// and the student. The kinds come from the real record, read and verified on the page. Everything is invented.
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { openOverview } from "./fixtures/work-overview-page";

/** The page opened, with the handles most of the tests below use. */
async function overview(page: Page) {
  const region = await openOverview(page);
  const columns = region.getByRole("group", { name: "Sesije pisanja" }).getByRole("button");
  await expect(columns).toHaveCount(11);
  return { region, columns, legend: page.getByRole("region", { name: "Odakle je tekst" }).locator('a[title="Prikaži mjesto u radu"]') };
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test.describe(() => {
    test.use({ viewport: { width, height } });

    test(`every session is one column in the replay's kinds, in both themes (${width} px)`, async ({ page }, info) => {
      const region = await openOverview(page);
      const columns = region.getByRole("group", { name: "Sesije pisanja" }).getByRole("button");
      await expect(columns).toHaveCount(11);
      // Whose work it is stands once, as text, at every width: in the bar, on a phone under the title.
      await expect(page.getByText(/^Student Ogledni, Seminarski rad/)).toBeVisible();
      // Every column stands whole inside the chart, the last one too.
      expect(await region.getByRole("group", { name: "Sesije pisanja" }).evaluate((group) => group.scrollWidth - group.clientWidth)).toBe(0);
      const edges = await columns.last().evaluate((column) => [...column.querySelectorAll("i")].map((i) => i.getBoundingClientRect().right - column.getBoundingClientRect().right));
      expect(Math.max(...edges)).toBeLessThanOrEqual(0);
      await expect(columns.nth(3)).toHaveAccessibleName(/^Sesija 4 od 11, Zalijepljeno 2\. 11\., 1 h 45 min, prije toga 8 dana bez pisanja, Upisano 261, Izmijenjeno 30, Zalijepljeno 90, Obrisano 52$/);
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
    });

    test(`a chosen session gives its figures, and the page its places (${width} px)`, async ({ page }, info) => {
      const { region, columns } = await overview(page);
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
      // Six places in the map, and one link for each way of writing named in the legend (R-53).
      await expect(origin.getByRole("link")).toHaveCount(10);
      const legend = origin.locator('a[title="Prikaži mjesto u radu"]');
      await expect(legend).toHaveCount(4);
      for (const way of await legend.all()) await expect(way).toHaveAttribute("href", /reprodukcija\?iz=summary&odlomak=[0-9a-f-]{36}$/);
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
      await expect(page.getByRole("list", { name: "Pokazatelji rada" }).getByRole("listitem")).toHaveText([
        "2.030riječi, traži se 1.500 do 2.500",
        "12 h 45 minpisanja, 11 sesija",
        "12 od 14izvora s popisa navedeno",
        "Bez odstupanjaoblik rada, Lekta",
        "Cjelovitzapis pisanja",
      ]);
      await page.getByText("Što brojke znače", { exact: true }).click();
      await expect(page.locator("[data-meaning]")).toHaveText([
        "Broje se riječi u tijelu rada. Broj ne pokazuje kvalitetu teksta.",
        "Minute uređivanja izvan zabilježenih praznina broje se jednom, bez stanki duljih od pet minuta. Taj zbroj ne mjeri trud ni vrijeme razmišljanja.",
        "Broje se različiti izvori s popisa navedeni u editoru. Broj ne pokazuje jesu li prikladni.",
        "Broje se odstupanja u obliku rada. Lekta ovdje ne ocjenjuje sadržaj.",
        "Praznine označavaju dijelove zapisa koji nedostaju. Ni cjelovit zapis ne pokazuje tko je pisao.",
      ]);
      await page.getByText("Svi podaci", { exact: true }).click();
      await page.getByText("Udio rada", { exact: true }).first().click();
      await expect(page.getByText("Umetnuto iz pomoćnika, 20", { exact: false })).toBeVisible();
      await axe(page, info, `pregled-${width}-udio`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    });

    test(`the replay opens at a chosen session and at a paste, and leads back (${width} px)`, async ({ page }) => {
      const { region, columns } = await overview(page);
      await columns.nth(3).focus();
      await page.keyboard.press("Enter");
      // The replay opens at the first change of that session, though its own sessions are openings of the work, and leads back to it.
      // "Važna mjesta" leads to the paste itself, not to the start of its session; what the record does not name stays at its minute.
      const lines = page.getByRole("region", { name: "Važna mjesta" }).getByRole("link");
      // The record is read and verified before the exact places stand.
      await expect(lines.nth(1)).toHaveAttribute("href", /promjena=/);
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
      await page.goBack();
      await page.goBack();
      await expect(columns).toHaveCount(11);
    });

    test(`the statements about the making lead to what explains them (${width} px)`, async ({ page }, info) => {
      const { region, columns } = await overview(page);
      // R-53: the statements about how the work was made lead to the view or the moment that explains them.
      const glance = page.getByRole("list", { name: "Pokazatelji rada" });
      await glance.getByRole("link", { name: "2.030" }).click();
      await expect(page.locator("#kako-je-nastao")).toBeFocused();
      // Its heading is read, not seen: the section it names is what comes into view.
      await expect(region).toBeInViewport();
      // The gaps stand inside the folded "Svi podaci": the link opens it and takes the reader there.
      // Finish the first jump and the initial layout before opening the fold.
      // A late font swap or an ongoing scroll can move the second target.
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await settle(page);
      const gaps = page.locator("#sm-praznine");
      await expect(gaps).toBeHidden();
      await glance.getByRole("link", { name: /^Cjelovit/ }).click();
      await expect(gaps).toBeFocused();
      // Check the final position after the fold has populated, without scrolling it in the test.
      await expect(page.getByRole("button", { name: "Isključi iz izvještaja" }).first()).toBeVisible();
      await settle(page);
      await expect(gaps).toBeFocused();
      await expect(gaps).toBeInViewport();
      await axe(page, info, `pregled-${width}-podaci`);
      // "Karta podrijetla" in the fold has no surface of its own, and its actions read as links.
      const map = page.getByRole("region", { name: "Karta podrijetla" });
      await expect(map.locator("[data-map-text]")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(map.getByRole("button", { name: "Sljedeće lijepljenje ili prijenos" })).toHaveCSS("border-top-width", "0px");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      // A paste in the folded data opens the replay at that very change.
      const exact = page.getByRole("link", { name: /^Prikaži mjesto u radu, / }).first();
      const change = /promjena=(\d+)/.exec((await exact.getAttribute("href"))!)![1]!;
      await exact.click();
      await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toHaveValue(change);
      await page.goBack();
      await expect(columns).toHaveCount(11);
    });

    test(`the share of the work and the legend lead to their paragraph (${width} px)`, async ({ page }) => {
      const { columns, legend } = await overview(page);
      // The share of the work leads to the table of paragraphs, and a row of it to that paragraph in the replay.
      await page.getByText("Svi podaci", { exact: true }).click();
      await page.getByText("Udio rada", { exact: true }).first().click();
      await page.getByRole("link", { name: "Nastanak po odlomcima" }).click();
      const paragraphs = page.getByRole("region", { name: "Nastanak po odlomcima" });
      await expect(paragraphs).toBeInViewport();
      const row = paragraphs.getByRole("link").first();
      const paragraph = /odlomak=([0-9a-f-]+)/.exec((await row.getAttribute("href"))!)![1]!;
      await row.click();
      await expect(page).toHaveURL(new RegExp(`odlomak=${paragraph}`));
      await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toBeAttached();
      await page.goBack();
      await expect(columns).toHaveCount(11);
      // A way of writing in the legend opens the replay at its first paragraph.
      const way = await legend.first().getAttribute("href");
      await legend.first().click();
      await expect(page).toHaveURL(new RegExp(`odlomak=${/odlomak=([0-9a-f-]+)/.exec(way!)![1]}`));
      await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toBeAttached();
    });
  });
}
