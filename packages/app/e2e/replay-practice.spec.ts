import { axe } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { citedReplay, serveSubmittedReplay } from "./fixtures/replay-annotations";

for (const [width, height] of [[360, 800], [390, 844], [1440, 900]] as const)
  test(`the student practises on a copy of a submitted change at ${width}`, async ({ page }) => {
    const { path } = await serveSubmittedReplay(page, await citedReplay());
    await page.setViewportSize({ width, height });
    const writes: string[] = [];
    await page.goto(`${path}&promjena=8`);
    const player = page.locator("[data-rp-window]");
    await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("7");
    const open = page.getByRole("button", { name: "Vježbaj od ovog trenutka" });
    if (width < 1000) await player.locator("[data-rp-mobile-row]").click();
    await expect(open).toBeVisible();
    await page.waitForLoadState("networkidle");
    page.on("request", r => { if (r.method() !== "GET") writes.push(r.url()); });
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Vježba obrane, promjena 7" });
    const field = dialog.getByRole("textbox", { name: "Tekst za vježbu" });
    await expect(field).toBeFocused();
    const text = "Ogledni početak. [Ogledić 2021, 7]\nDrugi ogledni odlomak. [Ogledić 2021, 12] Završni vlastiti unos.";
    await expect(field).toHaveValue(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expect.poll(() => dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await axe(page, test.info(), "replay-practice");
    const omits = dialog.getByText("Što vježba ne prikazuje", { exact: true });
    await omits.press("Enter");
    await expect(dialog.getByText("Kopija nema oblikovanja", { exact: false })).toBeVisible();
    await omits.press("Tab");
    await expect(dialog.getByRole("combobox", { name: "Primjeri za vježbu" })).toBeFocused();
    await field.fill("Moja vježba");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await open.click();
    await expect(field).toHaveValue(text);
    expect(writes).toEqual([]);
  });
