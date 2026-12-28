// What a student does all the time: insert something, go on typing, comment, fill a table. The text must land where the
// caret was, never in the title of the work or outside the sheet.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { clickBarTool } from "./fixtures/bar-tool";
import { filler, openInEditor } from "./fixtures/long-work";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const jcs = canonicalizeJcs(manuscript);

/** The work open; every save it sends goes to `saved`. */
async function openWork(page: Page, saved: string[] = []) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") { saved.push(request.postData() ?? "{}"); return; }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

/** The work open, with the caret in a new empty line under its first paragraph. */
async function newLine(page: Page) {
  const editor = await openWork(page);
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  // The browser reports a moved caret a moment after the key; an Enter before that splits the paragraph at the old place.
  await expect.poll(() => editor.evaluate((el) => {
    const { anchorNode, anchorOffset } = getSelection()!;
    const rest = document.createRange();
    rest.selectNodeContents(el.querySelector("p")!);
    rest.setStart(anchorNode!, anchorOffset);
    return rest.toString();
  })).toBe("");
  await editor.evaluate(() => new Promise((done) => { requestAnimationFrame(() => { requestAnimationFrame(done); }); }));
  await page.keyboard.press("Enter");
  return editor;
}

test.use({ viewport: { width: 1440, height: 900 } });

const command = async (page: Page, query: string) => {
  await page.keyboard.type(`/${query}`);
  await expect(page.getByRole("listbox", { name: "Naredbe" }).getByRole("option").first()).toBeVisible();
  await page.keyboard.press("Enter");
};
const title = (page: Page) => page.locator(".ProseMirror h2").first();

// In this work a formula stands right after the new line.
test("typing goes on under a page break and a table, not in the title", async ({ page }) => {
  await newLine(page);
  await command(page, "prijelom");
  await page.keyboard.type("Nova stranica");
  await expect(page.locator('.ProseMirror [data-atom="pageBreak"] ~ p').first()).toHaveText("Nova stranica");
  await page.keyboard.press("Enter");
  await command(page, "tablica");
  const dialog = page.getByRole("dialog", { name: "Tablica" });
  await dialog.getByRole("button", { name: "Umetni", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  // The writing starts in the first cell; the empty line under the table takes the text that follows it.
  await expect(page.locator('.ProseMirror [data-atom="table"] [data-row="0"][data-col="0"]').first()).toBeFocused();
  await page.keyboard.type("Cijena");
  await page.locator('.ProseMirror [data-atom="table"] + p').first().click();
  await page.keyboard.type("Ispod tablice");
  await expect(page.locator('.ProseMirror [data-atom="table"] + p').first()).toHaveText("Ispod tablice");
  await expect(title(page)).toHaveText("Kućno kompostiranje");
});

test("Shift+Enter starts a new line and Ctrl+Enter a new page", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("prvi");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("drugi");
  await page.keyboard.press("Control+Enter");
  await page.keyboard.type("treći");
  await expect(page.locator(".ProseMirror p", { hasText: /^prvi$/u })).toHaveCount(1);
  await expect(page.locator('.ProseMirror p:text-is("drugi") + [data-atom="pageBreak"]')).toHaveCount(1);
  await expect(page.locator('.ProseMirror [data-atom="pageBreak"] ~ p').first()).toHaveText("treći");
});

test("a new comment takes what is typed, and the text of the work stays", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("Ogledna tvrdnja");
  await page.keyboard.press("Control+Shift+ArrowLeft");
  // Wait for the browser selection to reach the editor before invoking the comment command.
  await expect.poll(() => page.evaluate(() => String(getSelection()).trim())).toBe("tvrdnja");
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await page.keyboard.press("Control+Alt+m");
  const field = page.getByRole("dialog", { name: "Novi komentar" }).getByRole("textbox");
  await expect(field).toBeFocused();
  await page.keyboard.type("Provjeriti ovu riječ");
  await expect(field).toHaveValue("Provjeriti ovu riječ");
  await expect(page.locator(".ProseMirror p", { hasText: "Ogledna tvrdnja" })).toBeVisible();
});

test("a footnote and a link take what is typed at once, and typing goes on after them", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("Vidi ");
  await command(page, "poveznica");
  const link = page.getByRole("dialog", { name: "Poveznica" });
  await expect(link.getByRole("textbox").first()).toBeFocused();
  await page.keyboard.type("https://primjer.invalid");
  await page.keyboard.press("Tab");
  await page.keyboard.type("stranicu");
  await page.keyboard.press("Enter");
  await expect(link).toHaveCount(0);
  await page.keyboard.type(" i bilješku ");
  await command(page, "fusnota");
  const note = page.getByRole("dialog", { name: "Fusnota" });
  await expect(note.getByRole("textbox")).toBeFocused();
  await page.keyboard.type("Objašnjenje uz tvrdnju");
  await expect(note.getByRole("textbox")).toHaveValue("Objašnjenje uz tvrdnju");
  await note.getByRole("button", { name: "Umetni" }).click();
  await expect(note).toHaveCount(0);
  await page.keyboard.type(" dalje");
  const line = page.locator(".ProseMirror p", { hasText: "Vidi stranicu i bilješku" });
  await expect(line).toContainText(" dalje");
  await expect(line.locator("a")).toHaveText("stranicu");
});

test("Tab in the last cell of a table adds a row and goes on in it", async ({ page }) => {
  await newLine(page);
  const table = page.locator('.ProseMirror [data-atom="table"]').first();
  const rows = await table.locator("tr").count();
  await table.locator("td").last().click();
  await page.keyboard.press("Tab");
  await expect(table.locator("tr")).toHaveCount(rows + 1);
  await page.keyboard.type("Novi grad");
  await expect(table.locator("tr").last().locator("td").first()).toHaveText("Novi grad");
});

test("Tab before the first letter of a paragraph keeps the author in the text", async ({ page }) => {
  const editor = await newLine(page);
  await page.keyboard.press("Tab");
  await page.keyboard.type("Uvučeni odlomak");
  await expect(page.locator(".ProseMirror p", { hasText: /^Uvučeni odlomak$/u })).toHaveCount(1);
  await page.keyboard.press("Shift+Tab");
  await expect(editor).not.toBeFocused();
});

// The first paragraph of this work is one of the versions of a paragraph, so the new line was begun by Enter in it.
test("what is written on after a version of a paragraph stays when that version is kept", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("Ogledni nastavak");
  await page.locator(".ProseMirror p").first().click();
  await clickBarTool(page, "convert", /^Uredi$/u);
  await page.getByRole("menuitem", { name: /^Zadrži samo ovu inačicu/u }).click();
  await expect(page.getByText("Zadržana je prikazana inačica. Ostale su obrisane.")).toBeVisible();
  await expect(page.locator(".ProseMirror p", { hasText: /^Ogledni nastavak$/u })).toHaveCount(1);
});

test("a table is moved, duplicated and deleted from Uredi, and Ctrl+Z brings it back", async ({ page }) => {
  const editor = await newLine(page);
  await page.keyboard.type("Ogledni redak");
  await page.keyboard.press("Enter");
  await command(page, "tablica");
  const dialog = page.getByRole("dialog", { name: "Tablica" });
  await dialog.getByRole("button", { name: "Umetni", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.ProseMirror [data-atom="table"] [data-row="0"][data-col="0"]:focus')).toHaveCount(1);
  await page.keyboard.type("Ogledne cijene");
  const mine = page.locator('.ProseMirror [data-atom="table"]', { hasText: "Ogledne cijene" });
  const act = async (name: RegExp) => {
    await mine.last().locator("td, th").first().click();
    await clickBarTool(page, "convert", /^Uredi$/u);
    await page.getByRole("menuitem", { name }).click();
  };
  await act(/^Pomakni odlomak gore/u);
  await expect(page.locator('.ProseMirror [data-atom="table"] + p', { hasText: /^Ogledni redak$/u })).toHaveCount(1);
  await act(/^Dupliciraj odlomak/u);
  await expect(mine).toHaveCount(2);
  const tableIds = () => mine.evaluateAll(tables => tables.map(table => table.getAttribute("data-node-id")));
  const before = await tableIds();
  expect(before.every(Boolean)).toBe(true);
  expect(new Set(before).size).toBe(2);
  await act(/^Obriši odlomak/u);
  await expect(mine).toHaveCount(1);
  await expect(page.getByText("Obrisano. Ctrl+Z vraća.")).toBeVisible();
  await expect(editor).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(mine).toHaveCount(2);
  expect(await tableIds()).toEqual(before);
});

// A table, a picture and a page break stand one after another in this work.
test("the arrows go through a table, a picture and a page break one by one, and never to the title", async ({ page }) => {
  await newLine(page);
  const selected = page.locator(".ProseMirror > .ProseMirror-selectednode");
  const blocks = ['[data-atom="table"]', "figure[data-image]", '[data-atom="pageBreak"]'];
  const at = async (block: string) => {
    await expect(selected).toHaveCount(1);
    await expect(page.locator(`.ProseMirror > ${block}.ProseMirror-selectednode`)).toHaveCount(1);
    await page.waitForTimeout(350); // the browser moves its own caret a moment later
    await expect(selected).toHaveCount(1);
  };
  await page.locator(`.ProseMirror > ${blocks[2]}`).first().click();
  await at(blocks[2]!);
  for (const [back, on] of [["ArrowUp", "ArrowDown"], ["ArrowLeft", "ArrowRight"]] as const) {
    for (const block of [blocks[1]!, blocks[0]!]) { await page.keyboard.press(back); await at(block); }
    for (const block of [blocks[1]!, blocks[2]!]) { await page.keyboard.press(on); await at(block); }
  }
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("Iza svega");
  await expect(page.locator(".ProseMirror > p").last()).toContainText("Iza svega");
  await expect(title(page)).toHaveText("Kućno kompostiranje");
});

test("ED-POB-102: a click between a table and a picture opens a place to write, and a letter never erases a block", async ({ page }) => {
  await newLine(page);
  const table = page.locator('.ProseMirror > [data-atom="table"]').first();
  const figure = page.locator(".ProseMirror > figure[data-image]").first();
  await figure.scrollIntoViewIfNeeded();
  const above = (await table.boundingBox())!;
  const below = (await figure.boundingBox())!;
  await page.mouse.click(below.x + 80, (above.y + above.height + below.y) / 2);
  await page.keyboard.type("Između");
  await expect(page.locator('.ProseMirror > [data-atom="table"] + p')).toHaveText("Između");
  await expect(page.locator(".ProseMirror > p + figure[data-image]")).toHaveCount(1);
  await expect(title(page)).toHaveText("Kućno kompostiranje");
});

test("ED-POB-102: a letter on a selected picture goes under it, not into the title, and is the student's own typing", async ({ page }) => {
  const saved: string[] = [];
  await openWork(page, saved);
  const figure = page.locator(".ProseMirror > figure[data-image]").first();
  await figure.scrollIntoViewIfNeeded();
  await expect(async () => {
    await figure.click();
    await expect(page.locator(".ProseMirror > figure.ProseMirror-selectednode")).toHaveCount(1, { timeout: 500 });
  }).toPass();
  await page.keyboard.type("Ispod slike");
  await expect(page.locator(".ProseMirror > figure[data-image] + p")).toHaveText("Ispod slike");
  await expect(title(page)).toHaveText("Kućno kompostiranje");
  // The evidence names a key as the source of every letter, the first one too.
  const events = () => saved.flatMap((body) => (JSON.parse(body) as { segments?: string[] }).segments ?? [])
    .flatMap((segment) => (JSON.parse(Buffer.from(segment, "base64").toString("utf8")) as { events: { source: string; steps: unknown }[] }).events);
  await expect.poll(() => events().length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(JSON.stringify(events()[0]?.steps)).toContain('"I');
  expect([...new Set(events().map((event) => event.source))]).toEqual(["editor"]);
});

test("ED-POB-100: Prenesi oblikovanje gives the look to one word, or to more until Esc", async ({ page }) => {
  await newLine(page);
  await page.keyboard.press("Control+b");
  await page.keyboard.type("Uzorak");
  await page.keyboard.press("Control+b");
  await page.keyboard.type(" jedan dva tri");
  const line = page.locator(".ProseMirror p", { hasText: /^Uzorak jedan dva tri$/u });
  const bold = line.locator("strong");
  const sheet = page.locator(".ProseMirror").first();
  const click = async (word: string, count = 1) => {
    const box = await line.evaluate((p, w) => {
      const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const at = n.textContent!.indexOf(w);
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(n, at); range.setEnd(n, at + w.length);
        const r = range.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }
      return null;
    }, word);
    await page.mouse.click(box!.x, box!.y, { clickCount: count });
  };
  const tool = page.locator('[data-toolbar-action="look"], [data-editor-chrome] button[aria-label="Prenesi oblikovanje"]').first();

  // One place: the word that is clicked, and the tool lets go by itself.
  await click("Uzorak", 2);
  await clickBarTool(page, "look", /^Prenesi oblikovanje$/u);
  await expect(tool).toHaveAttribute("aria-pressed", "true");
  await expect(sheet).toBeFocused();
  await click("dva");
  await expect(bold).toHaveText(["Uzorak", "dva"]);
  await expect(tool).toBeHidden();
  await click("tri");
  await expect(bold).toHaveCount(2);
  await page.keyboard.press("Control+z");
  await expect(bold).toHaveText(["Uzorak"]);

  // A second press keeps it for more places; Esc ends it. The keyboard gives it with Enter, and no line is broken.
  await click("Uzorak", 2);
  await clickBarTool(page, "look", /^Prenesi oblikovanje$/u);
  await tool.click();
  await expect(page.getByText("Završite tipkom Esc.")).toBeVisible();
  await expect(sheet).toBeFocused();
  await click("jedan");
  await expect(bold).toHaveText(["Uzorak", "jedan"]);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(bold).toHaveText(["Uzorak", "jedan", "tri"]);
  await page.keyboard.press("Escape");
  await expect(tool).toBeHidden();
  await click("dva");
  await expect(bold).toHaveCount(3);
  await expect(line).toHaveCount(1);
});

test("ED-POB-97: a click on a list marker, a heading number or a box name changes it", async ({ page }) => {
  const editor = await newLine(page);
  // The marker stands left of where the text starts, on its first line.
  const marker = async (selector: string, hasText: RegExp) => {
    const at = await editor.locator(selector, { hasText }).first().evaluate((el) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const node = walk.nextNode()!;
      const range = document.createRange();
      range.setStart(node, 0); range.setEnd(node, 1);
      const r = range.getBoundingClientRect();
      return { x: r.x - 9, y: r.y + r.height / 2 };
    });
    await page.mouse.click(at.x, at.y);
  };
  const choose = (dialog: string, name: string) => page.getByRole("dialog", { name: dialog }).getByRole("button", { name, exact: true }).click();

  await page.keyboard.type("- stavka");
  await marker('p[data-block="bullet-item"]', /^stavka$/u);
  await choose("Vrsta popisa", "Numerirani popis");
  await expect(editor.locator("p.ordered-item", { hasText: /^stavka$/u })).toHaveAttribute("data-number", "1.");
  await marker("p.ordered-item", /^stavka$/u);
  await choose("Vrsta popisa", "Običan tekst");
  await expect(editor.locator('p:not(.ordered-item):not([data-block])', { hasText: /^stavka$/u })).toHaveCount(1);

  await editor.locator("h2").first().scrollIntoViewIfNeeded();
  await marker("h2[data-chapter-number]", /Kućno/u);
  await choose("Razina naslova", "Naslov 3");
  await expect(editor.locator("h3", { hasText: "Kućno kompostiranje" })).toHaveCount(1);

  // The box of the work carries its kind as a button.
  const box = editor.locator("[data-box]").first();
  await box.getByRole("button", { name: /^Vrsta okvira: / }).click();
  await choose("Okvir", "Lema");
  await expect(box).toHaveAttribute("data-box", "lemma");
  await expect(box.getByRole("button", { name: "Vrsta okvira: Lema" })).toBeVisible();
});

// The quoted sentence is selected with its marks; the three ways must give the same sheet.
for (const way of ["Uredi", "desni klik", "naredbe"] as const) {
  test(`ED-POB-76: U blok-citat leaves the quote in its place without its marks (${way})`, async ({ page }) => {
    await newLine(page);
    const after = " To je polazište.";
    const quoted = "„Vrt je mali svijet.”";
    await page.keyboard.type(`Autor piše: ${quoted}${after}`);
    const line = page.locator(".ProseMirror p", { hasText: `Autor piše: ${quoted}${after}` });
    await line.evaluate(async (p, text) => {
      const node = p.firstChild!;
      const at = node.textContent!.indexOf(text);
      getSelection()!.setBaseAndExtent(node, at, node, at + text.length);
      // The editor reads the browser's selection a moment later.
      await new Promise((done) => { requestAnimationFrame(() => { requestAnimationFrame(done); }); });
    }, quoted);
    await expect.poll(() => page.evaluate(() => String(getSelection()))).toBe(quoted);
    if (way === "Uredi") {
      await clickBarTool(page, "convert", /^Uredi$/u);
      await page.getByRole("menuitem", { name: /^U blok-citat/u }).click();
    } else if (way === "desni klik") {
      await page.keyboard.press("Shift+F10");
      await page.getByRole("menuitem", { name: "U blok-citat" }).click();
    } else {
      await page.keyboard.press("Control+k");
      await page.getByRole("dialog").getByRole("combobox").fill("U blok-citat");
      await page.getByRole("option", { name: /^U blok-citat/u }).click();
    }
    const quote = page.locator('.ProseMirror [data-block="quote"]').filter({ hasText: /^Vrt je mali svijet\.$/u });
    await expect(quote).toHaveCount(1);
    await expect.poll(() => quote.evaluate((el) => [el.previousElementSibling?.textContent, el.nextElementSibling?.textContent])).toEqual(["Autor piše: ", "To je polazište."]);
    // The caret stays with the quote, and one Ctrl+Z takes back only the quote, not what was typed before it.
    await expect.poll(() => quote.evaluate((el) => el.contains(getSelection()!.anchorNode))).toBe(true);
    await page.keyboard.press("Control+z");
    await expect(line).toHaveCount(1);
    await expect(quote).toHaveCount(0);
  });
}

// The browser can report a moved caret only after the next key. A work of 200 or more blocks is also drawn in parts.
for (const [size, paragraphs] of [["short", 24], ["long", 260]] as const) for (const width of [390, 1440]) {
  test(`what is typed right after Ctrl+End, Ctrl+Home or a click lands there, in a ${size} work at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 844 });
    const texts = Array.from({ length: paragraphs }, (_, n) => filler(30, n + 1));
    const nodes = texts.map((text, n) => ({ type: "paragraph", id: `eeeeeeee-eeee-4eee-8eee-${String(n + 1).padStart(12, "0")}`, children: [{ type: "text", text, marks: [] }] }));
    const editor = await openInEditor(page, Buffer.from(canonicalizeJcs({ schemaVersion: 4, sources: [], nodes })));
    // Read from the work itself: in a long one a paragraph far from the caret is an empty box on the sheet.
    const written = () => editor.evaluate((el) => {
      const all: string[] = [];
      (el as unknown as { editor: { state: { doc: { forEach: (f: (node: { textContent: string }) => void) => void } } } }).editor.state.doc.forEach((node) => { all.push(node.textContent); });
      return all;
    });
    let expected = await written();
    expect(expected).toEqual(texts);
    // In the middle of a paragraph there may be the gap between two pages, and a press there leaves the caret where it was.
    const firstLine = { x: 100, y: 8 };
    // The late report comes only now and then, so every move is made several times.
    for (let i = 1; i <= 4; i++) {
      // Enter splits the paragraph the caret is in, so the two halves show where it was.
      const at = paragraphs / 2 + i;
      const paragraph = editor.locator("p, .long-chapter-placeholder").nth(at + 2 * (i - 1));
      await paragraph.click({ position: firstLine });
      // By its place in the work: the sheet draws page numbers inside the paragraph a page ends in.
      const place = await paragraph.evaluate((el) => {
        const { state, view } = (el.closest(".ProseMirror") as unknown as { editor: { state: { doc: { resolve: (pos: number) => { index: (depth: number) => number } } }; view: { posAtDOM: (node: Node, offset: number) => number } } }).editor;
        return state.doc.resolve(view.posAtDOM(el, 0)).index(0);
      });
      expect(place).toBeGreaterThan(0);
      const whole = expected[place]!;
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Enter");
      await page.keyboard.insertText(`Kraj ${i}.`);
      expected = [...expected, `Kraj ${i}.`];
      await expect.poll(written).toEqual(expected);
      await expect(editor.locator("p").last()).toHaveText(`Kraj ${i}.`);

      await paragraph.click({ position: firstLine });
      await page.keyboard.press("Enter");
      await page.keyboard.insertText(`Klik ${i}.`);
      await expect(editor.locator("p", { hasText: new RegExp(`^Klik ${i}\\.`) })).toHaveCount(1);
      const [head, tail] = (await written()).slice(place, place + 2) as [string, string];
      expect(head + tail.replace(`Klik ${i}.`, "")).toBe(whole);
      expected = [...expected.slice(0, place), head, tail, ...expected.slice(place + 1)];
      expect(await written()).toEqual(expected);

      await page.keyboard.press("Control+Home");
      await page.keyboard.press("Enter");
      await page.keyboard.insertText(`Početak ${i}.`);
      expected = ["", `Početak ${i}.${expected[0]}`, ...expected.slice(1)];
      await expect.poll(written).toEqual(expected);
      await expect(editor.locator("p").nth(1)).toHaveText(new RegExp(`^Početak ${i}\\.`));
    }
  });
}
