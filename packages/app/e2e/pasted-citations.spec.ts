import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test } from "./fixtures/test";
import { longWork, openInEditor } from "./fixtures/long-work";

for (const [width, fromWork] of [[390, false], [1440, false], [390, true]] as const) {
  test(`ED-POB-110: review a possible citation without rewriting the draft at ${width}px (${fromWork ? "selection" : "paste"})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const submissions: string[] = [];
    page.on("request", (req) => {
      if (req.method() !== "GET" && /\/(submit|submissions?)($|\/)/.test(new URL(req.url()).pathname)) submissions.push(req.url());
    });
    const editor = await openInEditor(page, (await longWork()).document);
    const citation = width === 390 ? "Primjer i Uzorak, 2022: 3–4" : "(Primjer i Uzorak, 2022)";
    const group = width === 390 ? `(Drugi, 2019; ${citation})` : citation;
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(`Usporedi rad ${group} u kontekstu.`);
    await expect(editor).toContainText(citation);
    const lines = [
      "Primjer, A. i Uzorak, B. (2022). Ogledna knjiga. Grad: Nakladnik.",
      "Primjer, A. (2021). Ogledni članak. Časopis, 4(2), 5–9.",
      "nepotpuno",
    ];
    if (fromWork) {
      for (const line of lines) {
        await page.keyboard.press("Enter");
        await page.keyboard.insertText(line);
      }
      // Set a native range across the entries, independent of wrapping and pagination.
      // The editor may redraw the paragraphs right after typing and drop the range, so set and read it together.
      await expect(async () => {
        const selected = await editor.evaluate((sheet, entries) => {
          const paragraphs = Array.from(sheet.querySelectorAll("p"));
          const first = paragraphs.find(p => p.textContent?.includes(entries[0]!));
          const last = paragraphs.find(p => p.textContent?.includes(entries.at(-1)!));
          if (!first || !last) throw new Error("Missing bibliography fixture");
          getSelection()!.setBaseAndExtent(first, 0, last, last.childNodes.length);
          return getSelection()!.toString().trim().split(/\n+/);
        }, lines);
        expect(selected).toEqual(lines);
        expect(await page.evaluate(() => getSelection()?.toString().trim().split(/\n+/))).toEqual(lines);
      }).toPass({ timeout: 5000 });
    }
    // Pagination can move page numbers when the side panel opens.
    const draftText = () => editor.evaluate((element) => {
      const copy = element.cloneNode(true) as HTMLElement;
      copy.querySelectorAll(".ductura-page-gap").forEach((gap) => gap.remove());
      return copy.textContent;
    });
    const before = await draftText();

    const sources = width < 600
      ? page.getByRole("tab", { name: /^Izvori/ })
      : page.locator('[role="tab"][data-group="sources"]');
    if (!await sources.isVisible()) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
    await sources.click();
    await page.getByRole("button", { name: "Uvezi izvore", exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: "Uvezi izvore" });
    await dialog.getByRole("button", { name: "Zalijepljeni popis literature" }).click();
    if (fromWork) {
      await dialog.getByRole("button", { name: "Preuzmi označeni tekst iz rada" }).click();
      await expect(dialog.getByRole("textbox")).toHaveValue(lines.join("\n"));
    } else {
      await dialog.getByRole("textbox").fill(lines.join("\n"));
    }
    await dialog.getByRole("button", { name: "Provjeri popis" }).click();
    const records = dialog.getByRole("checkbox");
    await expect(records).toHaveCount(2);
    await records.first().check();
    await dialog.getByRole("button", { name: "Uvezi označeno (1)" }).click();
    await expect(dialog).toContainText("Dodano izvora: 1");
    await expect(dialog).toContainText("Mogući navod 1 od 1");
    await expect(dialog.locator("mark")).toHaveText(citation);
    await dialog.getByRole("button", { name: "Zatvori uvoz i označi navod u radu" }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe(citation);
    expect(await draftText()).toEqual(before);
    expect(submissions).toEqual([]);
  });
}

for (const width of [390, 1440]) {
  test(`ED-POB-110: explicitly link one citation and undo it separately at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const editor = await openInEditor(page, (await longWork()).document);
    const block = editor.locator("p").filter({ hasText: "Završni ogledni odlomak." }).first();
    await block.click({ position: { x: 30, y: 8 } });
    await page.keyboard.press("Home");
    const sentence = "Vidi (Primjer, 2022: 3-4). ";
    await page.keyboard.type(sentence);
    await expect(block).toContainText(sentence.trim());
    const before = await block.textContent();
    const sources = width < 600
      ? page.getByRole("tab", { name: /^Izvori/ })
      : page.locator('[role="tab"][data-group="sources"]');
    if (!await sources.isVisible()) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
    await sources.click();
    await page.getByRole("button", { name: "Uvezi izvore", exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: "Uvezi izvore" });
    await dialog.getByRole("button", { name: "Zalijepljeni popis literature" }).click();
    await dialog.getByRole("textbox").fill("Primjer, A. (2022). Ogledna knjiga. Grad: Nakladnik.");
    await dialog.getByRole("button", { name: "Provjeri popis" }).click();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Uvezi označeno (1)" }).click();
    await dialog.getByRole("button", { name: "Pregledaj povezivanje" }).click();
    await expect(dialog.getByText("Ovako će navod izgledati u radu")).toBeFocused();
    expect(await block.textContent()).toEqual(before);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Zamijeni označeni tekst navodom" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toContainText("Navod je povezan s izvorom.");
    await expect(block.locator("[data-citation]")).toHaveAttribute("data-locator", "3-4");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await editor.focus();
    await page.keyboard.press("Control+z");
    await expect.poll(() => block.textContent()).toEqual(before);
    await expect(block.locator("[data-citation]")).toHaveCount(0);
  });
}

test("ED-POB-110: a book and article with the same author, year and title leave the citation ambiguous", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 844 });
  await startWithEditorPanel(page);
  const editor = await openInEditor(page, (await longWork()).document);
  const block = editor.locator("p").filter({ hasText: "Završni ogledni odlomak." }).first();
  await block.click({ position: { x: 30, y: 8 } });
  await page.keyboard.press("Home");
  await page.keyboard.insertText("Vidi (Primjer, 2022). ");
  await expect(block).toContainText("(Primjer, 2022)");
  const before = await block.textContent();

  await page.locator('[role="tab"][data-group="sources"]').click();
  await page.getByRole("button", { name: "Uvezi izvore", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Uvezi izvore" });
  await dialog.getByRole("button", { name: "Zalijepljeni popis literature" }).click();
  await dialog.getByRole("textbox").fill([
    "Primjer, A. (2022). Ogled. Zagreb: Naklada.",
    "Primjer, A. (2022). Ogled. Časopis, 4(2), 5–9.",
  ].join("\n"));
  await dialog.getByRole("button", { name: "Provjeri popis" }).click();
  // The importer keeps one row for a title and year. The skipped record
  // still matters when deciding whether the citation is unambiguous.
  await expect(dialog.getByRole("checkbox")).toHaveCount(1);
  await expect(dialog).toContainText("Naslov i godina već postoje u radu ili na popisu.");
  await expect(dialog).toContainText("Isti navod može upućivati na više izvora.");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Uvezi označeno (1)" }).click();
  await expect(dialog).toContainText("Dodano izvora: 1");
  await expect(dialog.getByRole("button", { name: "Pregledaj povezivanje" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Zatvori uvoz i označi navod u radu" })).toHaveCount(0);
  await expect(block.locator("[data-citation]")).toHaveCount(0);
  expect(await block.textContent()).toEqual(before);
});

test("ED-POB-110: a numbered citation is suggested from the list's own number and linked on confirmation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 844 });
  await startWithEditorPanel(page);
  const editor = await openInEditor(page, (await longWork()).document);
  const block = editor.locator("p").filter({ hasText: "Završni ogledni odlomak." }).first();
  await block.click({ position: { x: 30, y: 8 } });
  await page.keyboard.press("Home");
  await page.keyboard.insertText("Vidi rad [1]. ");
  await expect(block).toContainText("[1]");
  const before = await block.textContent();

  await page.locator('[role="tab"][data-group="sources"]').click();
  await page.getByRole("button", { name: "Uvezi izvore", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Uvezi izvore" });
  await dialog.getByRole("button", { name: "Zalijepljeni popis literature" }).click();
  await dialog.getByRole("textbox").fill("[1] Primjer, A. (2022). Ogledna knjiga. Grad: Nakladnik.");
  await dialog.getByRole("button", { name: "Provjeri popis" }).click();
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Uvezi označeno (1)" }).click();
  await expect(dialog.locator("mark")).toHaveText("[1]");
  await dialog.getByRole("button", { name: "Pregledaj povezivanje" }).click();
  expect(await block.textContent()).toEqual(before);
  await dialog.getByRole("button", { name: "Zamijeni označeni tekst navodom" }).click();
  await expect(block.locator("[data-citation]")).toHaveCount(1);
});
