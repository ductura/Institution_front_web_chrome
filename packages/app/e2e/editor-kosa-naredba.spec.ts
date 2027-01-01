// NAR-3, NAR-7: "/" finds a command by the word a student types, without its signs too, and offers the inserts of Umetni.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { signedCommits } from "./fixtures/signed-commits";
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

/** The work open, with the caret in a new empty line under its first paragraph. `saving`: the server takes what is typed. */
async function newLine(page: Page, saving = false) {
  const fake = generatedServer("puno");
  const opening = (body: string | undefined) => {
    const result = JSON.parse(body ?? "{}");
    delete result.schemaVersion;
    return {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    };
  };
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    return route.fulfill({ json: opening(response.body) });
  });
  if (saving) {
    const opened = fake.answer("student", "POST", "/api/v1/evidence/open");
    if (opened === "hang") throw new Error("Missing work in puno");
    await signedCommits(page, opening(opened.body), () => undefined);
  }
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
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

test("a word without its signs finds the command, and Enter runs it", async ({ page }) => {
  const editor = await newLine(page);
  const menu = page.getByRole("dialog", { name: "Naredbe" });
  await page.keyboard.type("/biljeska");
  await expect(menu.getByRole("option", { selected: true })).toContainText("/fusnota");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: /fusnot/iu })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).not.toContainText("/biljeska");
});

test("a numbered list, the title and a page break come from the slash", async ({ page }) => {
  const editor = await newLine(page);
  const breaks = await editor.locator('[data-atom="pageBreak"], [data-type="pageBreak"], .page-break').count();
  await page.keyboard.type("/numer");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ogledna prva");
  await expect(editor.locator('[data-block="ordered-item"]', { hasText: "Ogledna prva" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/tekst");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ogledni odlomak");
  await expect(editor.locator("p", { hasText: "Ogledni odlomak" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/naslov");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ogledni naslov");
  await expect(editor.locator("h1", { hasText: "Ogledni naslov" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/stranica");
  await expect(page.locator('[role="option"][aria-selected="true"]')).toContainText("/prijelom");
  await page.keyboard.press("Enter");
  await expect(editor.locator('[data-atom="pageBreak"], [data-type="pageBreak"], .page-break')).toHaveCount(breaks + 1);
});

test("a command the paragraph cannot take says why, and one it already is only goes away", async ({ page }) => {
  const editor = await newLine(page);
  const menu = page.getByRole("dialog", { name: "Naredbe" });
  await page.keyboard.type("Ogledni redak /tekst");
  await expect(menu.getByRole("option", { selected: true })).toContainText("/tekst");
  await page.keyboard.press("Enter");
  await expect(editor.locator("p", { hasText: /^Ogledni redak\s*$/u })).toHaveCount(1);

  // The paragraph above holds a formula, which a heading may not.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await page.keyboard.type(" /naslov");
  const heading = menu.getByRole("option", { name: /^\/naslov(?!nica)/u }).first();
  await expect(heading).toHaveAttribute("aria-disabled", "true");
  await expect(heading).toContainText("naslov ne može imati navod, fusnotu ni formulu");
});

test("Tab in a list item keeps the caret in the text", async ({ page }) => {
  const editor = await newLine(page);
  await page.keyboard.type("- Ogledna stavka");
  await page.keyboard.press("Tab");
  await page.keyboard.type(" i dalje");
  await expect(editor.locator('[data-block="bullet-item"]', { hasText: "Ogledna stavka i dalje" })).toHaveCount(1);
});

test("the lines of a passage from a PDF are joined on the student's click", async ({ page }) => {
  const editor = await newLine(page, true);
  await editor.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Ogledni mlinar je svako jutro mljeo pšenicu i ječam za cijelo se-\r\nlo, a brašno je u platnenim vrećama nosio na sajam u susjedno\r\nmjesto.");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  const joined = editor.locator("p", { hasText: "Ogledni mlinar je svako jutro mljeo pšenicu i ječam za cijelo selo, a brašno je u platnenim vrećama nosio na sajam u susjedno mjesto." });
  await expect(joined).toHaveCount(0);
  await page.getByRole("button", { name: "Spoji retke" }).click();
  await expect(joined).toHaveCount(1);
  await expect(page.getByText("Retci su spojeni.")).toBeInViewport({ ratio: 1 });
  await page.keyboard.type(" Dalje.");
  await expect(joined).toContainText("mjesto. Dalje.");
});

// ED-POB-104: "Svi alati" knows the names of Word and LibreOffice, also on a phone.
for (const width of [1440, 360]) {
  test(`a tool is found by the name another program uses, at ${width}`, async ({ page }) => {
    await newLine(page);
    await page.setViewportSize({ width, height: 800 });
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Svi alati" });
    const field = dialog.getByRole("combobox");
    const marked = dialog.getByRole("option", { selected: true });
    await field.fill("insert page break");
    await expect(marked).toHaveAccessibleName(/^Prijelom stranice/u);
    await field.fill("opis");
    await expect(marked).toHaveAccessibleName(/^Tablica/u);
    await field.fill("Umetni fusnotu");
    await expect(marked).toHaveAccessibleName(/^Fusnota/u);
    await expect(marked).toBeInViewport({ ratio: 1 });
    // The note is written in the window itself, so Enter leads into its field, on a phone in the second step.
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("textbox", { name: "Tekst fusnote" })).toBeFocused();
  });
}

/** The boxes of the offers and of the line with the caret, the top of the sheet, and whether every button can be hit. */
const placed = (page: Page) => page.evaluate(async () => {
  // What is painted: the place is chosen after the layout of the frame the offer appears in, before its paint.
  for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
  const box = document.querySelector("[data-paste-offers]")!;
  const range = getSelection()!.getRangeAt(0).cloneRange();
  const line = range.getClientRects()[0] ?? (range.startContainer as Element).getBoundingClientRect();
  const { top, bottom, left, right } = box.getBoundingClientRect();
  const buttons = [...box.querySelectorAll("button")].map((el) => {
    const r = el.getBoundingClientRect();
    return { height: r.height, hit: el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
  });
  return { inside: top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth, buttons,
    covered: line.bottom > top && line.top < bottom, sheet: document.querySelector(".ProseMirror")!.getBoundingClientRect().top };
});

for (const width of [1440, 1250, 1050, 400]) for (const low of [false, true]) test(`the offers after a paste are on the screen at ${width} px${low ? ", with the caret low" : ""}`, async ({ page }) => {
  const editor = await newLine(page);
  await page.setViewportSize({ width, height: 900 });
  // The pages are laid out again for the new width a moment after the resize; only then is a place on the sheet final.
  await expect.poll(() => page.locator("main > .sheet").evaluate((sheet, view) =>
    (sheet as HTMLElement).dataset.pages === view && parseFloat(getComputedStyle(sheet).getPropertyValue("--pg-w")) === sheet.clientWidth,
  width === 400 ? "paper" : "a4")).toBe(true);
  // Both places are set here: the title page above the text would otherwise decide how low the caret stands.
  await editor.evaluate((el, low) => {
    let stage = el.parentElement!;
    while (stage.scrollHeight <= stage.clientHeight || !/auto|scroll/u.test(getComputedStyle(stage).overflowY)) stage = stage.parentElement!;
    const line = getSelection()!.anchorNode as Element;
    // The sheet scrolls smoothly by itself; here it must be in place before the paste.
    const at = line.getBoundingClientRect(), port = stage.getBoundingClientRect();
    stage.scrollBy({ top: low ? at.bottom - port.bottom + 130 : at.top - port.top - 200, behavior: "instant" });
  }, low);
  const paste = (text: string) => editor.evaluate((el, pasted) => {
    const data = new DataTransfer();
    data.setData("text/plain", pasted);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
  // Measured without a click: Playwright would scroll the page to a button the student does not see.
  const seen = async (buttons: number) => {
    await expect.poll(async () => (await placed(page)).buttons.length).toBe(buttons);
    const now = await placed(page);
    expect(now).toMatchObject({ inside: true, covered: false });
    for (const button of now.buttons) {
      expect(button.hit).toBe(true);
      if (width === 400) expect(button.height).toBeGreaterThanOrEqual(44);
    }
  };
  await paste("Ogledni mlinar je svako jutro mljeo pšenicu i ječam za cijelo se-\r\nlo, a brašno je u platnenim vrećama nosio na sajam u susjedno\r\nmjesto.");
  await seen(2);
  expect(await page.locator("[data-paste-offers]").getAttribute("data-at")).toBe(low ? "top" : null);
  // The caret stays in the text. Alt+F10 goes to the tool row, and the offer comes right after its tools.
  await expect(editor).toBeFocused();
  await page.keyboard.press("Alt+F10");
  await expect(editor).not.toBeFocused();
  const join = page.getByRole("button", { name: "Spoji retke" });
  let tabs = 0;
  while (tabs < 12 && !(await join.evaluate((el) => el === document.activeElement))) { await page.keyboard.press("Tab"); tabs++; }
  await expect(join).toBeFocused();
  // Esc in the text leaves the paste as it is, and the sheet has not moved for the offer. By now the scroll of the
  // paste itself, to the line with the caret, is over.
  const open = (await placed(page)).sheet;
  await editor.evaluate((el) => { (el as HTMLElement).focus({ preventScroll: true }); });
  await page.keyboard.press("Escape");
  await expect(join).toHaveCount(0);
  expect((await placed(page)).sheet).toBe(open);
  await paste("Ogledni mlinar je svako jutro mljeo pšenicu i ječam za cijelo selo.");
  await seen(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

// NAR-2, SVI-ALATI: every tool says its shortcut or what has to be done first, and beside the list what it does.
async function checkToolHints(page: Page, width: number, touch: boolean) {
  await newLine(page);
  await page.setViewportSize({ width, height: 800 });
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Svi alati" });
  const option = (name: string) => dialog.getByRole("option", { name, exact: true });
  await expect(option("Podebljano")).toHaveAccessibleDescription(/Ctrl\+B/u);
  const shortcut = option("Podebljano").locator("kbd");
  await expect(shortcut).toHaveText("Ctrl+B");
  expect(await page.evaluate(() => matchMedia("(pointer: fine)").matches)).toBe(!touch);
  if (touch) await expect(shortcut).toBeHidden();
  else {
    await expect(shortcut).toBeVisible();
    await shortcut.scrollIntoViewIfNeeded();
    await expect(shortcut).toBeInViewport();
  }
  await expect(option("Ukloni oblikovanje").locator("small")).toBeVisible();
  await expect(option("Uredi tablicu").locator("small")).toBeVisible();
  await expect(option("Ukloni oblikovanje").locator("small")).toHaveText("Prvo označite tekst.");
  await expect(option("Uredi tablicu").locator("small")).toHaveText("Prvo kliknite u tablicu.");
  await expect(option("Uredi tablicu")).toHaveAccessibleDescription(/Prvo kliknite u tablicu/u);
  const wide = await dialog.evaluate((el) => [...el.querySelectorAll('[role="option"]')].filter((o) => o.scrollWidth > o.clientWidth).map((o) => o.textContent));
  expect(wide).toEqual([]);
  return { dialog, option };
}

test.describe("the touch layout of Svi alati", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("a 360px phone shows reasons without desktop key badges", async ({ page }) => {
    await checkToolHints(page, 360, true);
  });
});

for (const width of [1440, 360]) {
  test(`every tool of "Svi alati" shows its shortcut or what it waits for at ${width}px`, async ({ page }, info) => {
    const { dialog, option } = await checkToolHints(page, width, false);
    const run = dialog.locator("[data-pick-run]");
    // A grey tool says the same beside its button, and nothing runs it.
    await option("Uredi tablicu").click({ force: true }); // Playwright waits for a greyed option to become enabled.
    await expect(run).toBeDisabled();
    await expect(run).toHaveAccessibleDescription("Prvo kliknite u tablicu.");
    if (width === 360) await dialog.getByRole("button", { name: "Svi alati" }).click();
    else await expect(dialog.getByRole("combobox")).toBeFocused();
    // A tab holds only its tools; the arrows open the next one.
    const tab = (name: string) => dialog.getByRole("tab", { name, exact: true });
    await tab("Umetni").click();
    await expect(option("Fusnota").first()).toBeVisible();
    await expect(option("Podebljano")).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await expect(tab("Oblikuj")).toHaveAttribute("aria-selected", "true");
    await expect(tab("Oblikuj")).toBeFocused();
    await expect(option("Podebljano").first()).toBeVisible();
    // The gold line stands under the open tab.
    await expect.poll(() => dialog.evaluate((el) => {
      const row = el.querySelector('[role="tablist"]')!;
      const [open, line] = [row.querySelector('[aria-selected="true"]')!, row.querySelector('span[aria-hidden]')!].map((one) => one.getBoundingClientRect());
      return Math.round(Math.abs(open!.left - line!.left) + Math.abs(open!.width - line!.width));
    })).toBeLessThanOrEqual(1);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `svi-alati-${width}-${theme}`);
    }
  });
}

// SVI-ALATI: the size of a table and the text of a footnote are entered in the window, and what comes out stands in the work.
// Keep the full keyboard and insertion flow in each theme. Four axe scans
// in one browser test could exhaust the 30 s limit on a busy runner.
for (const width of [1440, 360]) for (const theme of ["dark", "light"] as const) {
  test(`"Svi alati" takes the size of a table and the text of a footnote at ${width}px (${theme})`, async ({ page }, info) => {
    const editor = await newLine(page);
    await page.setViewportSize({ width, height: 800 });
    await setTheme(page, theme);
    const dialog = page.getByRole("dialog", { name: "Svi alati" });
    const run = dialog.locator("[data-pick-run]");
    const pick = async (name: string) => {
      await page.keyboard.press("Control+k");
      if (width === 360) await dialog.getByRole("combobox").click();
      await expect(dialog.getByRole("combobox")).toBeFocused();
      await page.keyboard.type(name);
      if (width === 360) await dialog.getByRole("option", { name, exact: true }).first().click();
      else await expect(dialog.getByRole("option", { name, exact: true }).first()).toHaveAttribute("aria-selected", "true");
    };
    const looks = async (name: string) => {
      await setTheme(page, theme);
      await axe(page, info, `svi-alati-${name}-${width}-${theme}`);
    };
    await page.keyboard.type("Udio lokalnih tema.");
    await pick("Fusnota");
    const field = dialog.getByRole("textbox", { name: "Tekst fusnote" });
    // Taking it while it is empty leads into the field.
    if (width === 360) await expect(field).toBeFocused();
    else { await page.keyboard.press("Enter"); await expect(field).toBeFocused(); }
    await page.keyboard.type("Prema analizi objava.");
    await looks("fusnota");
    const notes = await editor.locator("[data-footnote]").count();
    await field.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(editor.locator("[data-footnote]")).toHaveCount(notes + 1);
    await expect(editor.locator("p", { hasText: "Udio lokalnih tema." }).locator("[data-footnote]")).toHaveCount(1);
    // The caret stands after the number: the next letter goes on with the sentence.
    await page.keyboard.type(" Zato");
    await expect(editor.locator("p", { hasText: "Udio lokalnih tema." })).toContainText("Zato");

    const tables = await editor.locator("[data-table-grid], table").count();
    await pick("Tablica");
    await expect(dialog.getByText("3 retka, 3 stupca", { exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: "2 retka, 4 stupca", exact: true }).click();
    await expect(dialog.getByText("2 retka, 4 stupca", { exact: true })).toBeVisible();
    await looks("tablica");
    if (width === 360) {
      const small = await dialog.locator("[data-table-size] button").evaluateAll((all) => all.filter((one) => one.getBoundingClientRect().height < 44).length);
      expect(small).toBe(0);
    }
    await run.click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => editor.locator("[data-table-grid], table").count()).toBeGreaterThan(tables);
  });
}

for (const width of [1440, 360]) {
  test(`Svi alati finds a passage and selects it in the work at ${width}px`, async ({ page }) => {
    const editor = await newLine(page);
    await page.setViewportSize({ width, height: 800 });
    await page.keyboard.insertText("Uredništvo prati vodostaj rijeke.");
    await expect(editor).toContainText("vodostaj");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Svi alati" });
    await dialog.getByRole("combobox").fill("vodostaj");
    const passage = dialog.getByRole("option").filter({ hasText: "vodostaj" });
    await expect(passage).toHaveCount(1);
    await passage.click();
    if (width === 360) await dialog.getByRole("button", { name: /Idi na mjesto u radu/u }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => editor.evaluate((el) => {
      const selection = getSelection();
      return selection && el.contains(selection.anchorNode) ? selection.toString() : "";
    })).toBe("vodostaj");
  });
}
