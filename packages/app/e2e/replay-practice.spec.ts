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
    // The copy is the formatted work of that step, not its bare words.
    for (const words of ["Ogledni početak.", "Drugi ogledni odlomak.", "Završni vlastiti unos."])
      await expect(field.locator("p", { hasText: words }).first()).toBeVisible();
    const text = await field.innerText();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expect.poll(() => dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await axe(page, test.info(), "replay-practice");
    const omits = dialog.getByText("Što vježba ne prikazuje", { exact: true });
    await omits.press("Enter");
    await expect(dialog.getByText("Kopija je jedan dugi list", { exact: false })).toBeVisible();
    await omits.press("Tab");
    await expect(dialog.getByRole("combobox", { name: "Primjeri za vježbu" })).toBeFocused();
    await field.fill("Moja vježba");
    // A selection begun in the field and let go beside the dialog is no wish to close it.
    await field.scrollIntoViewIfNeeded();
    const box = (await field.boundingBox())!;
    await page.mouse.move(box.x + 60, box.y + 24);
    await page.mouse.down();
    await page.mouse.move(2, 2, { steps: 4 });
    await page.mouse.up();
    await expect(field).toHaveText("Moja vježba");
    const goOn = dialog.getByRole("button", { name: "Nastavi pisati" });
    await expect(goOn).toBeHidden();
    // A click beside it, and Escape, ask first; Escape again goes back to the words.
    await page.mouse.click(2, 2);
    await expect(goOn).toBeFocused();
    await axe(page, test.info(), "replay-practice-unsaved");
    await page.keyboard.press("Escape");
    await expect(goOn).toBeHidden();
    await expect(field).toBeFocused();
    await expect(field).toHaveText("Moja vježba");
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "Odbaci i zatvori", exact: true }).click();
    await expect(dialog).toBeHidden();
    await open.click();
    await expect(field).toHaveText(text, { useInnerText: true });
    expect(writes).toEqual([]);
  });
