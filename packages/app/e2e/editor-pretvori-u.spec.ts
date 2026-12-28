// ED-POB-99: "Pretvori u" from the menu in the text and from the table's bar, on a computer and on a phone. Every value is
// invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { pressBarItem } from "./fixtures/table-bar";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-0000000009${String(n).padStart(2, "0")}`;
const plain = (text: string) => ({ type: "text", text, marks: [] as object[] });
const document = {
  ...FIXTURE_V4,
  sources: [],
  nodes: [
    { type: "heading", id: id(10), level: 1, children: [plain("Ogledni rad")] },
    { type: "paragraph", id: id(11), children: [plain("Metoda")] },
    { type: "paragraph", id: id(12), children: [plain("Gredica | Broj")] },
    { type: "paragraph", id: id(13), children: [{ type: "text", text: "Sjeverna", marks: ["bold"] }, plain(" | 2")] },
    { type: "paragraph", id: id(14), children: [plain("Tvrdnja"), { type: "footnote", text: "Ogledna bilješka" }] },
    { type: "paragraph", id: id(15), children: [plain("Kraj rada.")] },
  ],
};

/** A v5 work whose table has its own measures, and lines with | round them. */
const measured = {
  ...document,
  schemaVersion: 5,
  nodes: [
    { type: "heading", id: id(10), level: 1, children: [plain("Ogledni rad")] },
    { type: "table", id: id(16), rows: [["Skup", "Oznaka"], ["Sjeverni", "a | b"]], header: true, stripes: false, landscape: false, title: "Oznake gredica", columnWidths: [140, 60] },
    { type: "paragraph", id: id(17), children: [plain("| Gredica | Broj |")] },
    { type: "paragraph", id: id(19), children: [plain("|---|---|")] },
    { type: "paragraph", id: id(18), children: [plain("| Južna | 4 |")] },
    { type: "paragraph", id: id(15), children: [plain("Kraj rada.")] },
  ],
};

async function openWork(page: Page, content: object = document, version: 4 | 5 = 4) {
  const jcs = canonicalizeJcs(content as never);
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    // The server keeps no ranges of origin for this invented work, as for a new one.
    if (path.endsWith("/origin-segments") && request.method() === "GET") return route.fulfill({ json: { ...JSON.parse(response.body ?? "{}"), revision: null, segments: [] } });
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: version, revisionZeroHash: version === 4 ? REVISION_ZERO_V4_SHA256 : REVISION_ZERO_V5_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

/** In the page: puts every work with changes kept on this device in `state`, as a refused commit leaves it; how many. */
async function markJournal(state: string): Promise<number> {
  let count = 0;
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(name!);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const owed = db.objectStoreNames.contains("pending") && await new Promise<number>((resolve) => {
      const rows = db.transaction("pending").objectStore("pending").count();
      rows.onsuccess = () => resolve(rows.result);
      rows.onerror = () => resolve(0);
    });
    if (owed) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction("meta", "readwrite");
        tx.objectStore("meta").openCursor().onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
          if (cursor === null) return;
          cursor.update({ ...cursor.value, state });
          count += 1;
          cursor.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    db.close();
  }
  return count;
}

const kinds = (page: Page) => page.getByRole("menu", { name: "Pretvori u" });
/** The menu of the text (ED-KRUG-01: a right click opens the ring there), at the caret after a press on the line. */
const menuOn = async (page: Page, text: string) => {
  await line(page, text).click({ position: { x: 20, y: 10 } });
  await page.keyboard.press("Shift+F10");
};
const line = (page: Page, text: string) => page.locator(".ProseMirror p").filter({ hasText: text });

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a paragraph becomes a chapter, and a paragraph with a footnote says why it cannot", async ({ page }) => {
    const editor = await openWork(page);
    await menuOn(page, "Metoda");
    await page.getByRole("menuitem", { name: "Pretvori u…" }).click();
    await expect(kinds(page).getByRole("menuitem", { name: "Običan tekst" })).toBeDisabled();
    await kinds(page).getByRole("menuitem", { name: "Poglavlje", exact: true }).click();
    await expect(editor.locator("h2").filter({ hasText: "Metoda" })).toBeVisible();
    // The caret stays in the heading, so writing goes on at once.
    await page.keyboard.press("End");
    await page.keyboard.type(" rada");
    await expect(editor.locator("h2").filter({ hasText: "Metoda rada" })).toBeVisible();

    await menuOn(page, "Tvrdnja");
    await page.getByRole("menuitem", { name: "Pretvori u…" }).click();
    await kinds(page).getByRole("menuitem", { name: "Poglavlje", exact: true }).click();
    const refusal = page.getByRole("dialog", { name: "To se ne može pretvoriti" });
    await expect(refusal).toContainText("fusnotu");
    await refusal.getByRole("button", { name: "U redu" }).click();
    await expect(line(page, "Tvrdnja")).toHaveCount(1);
  });

  test("two lines become a table after the loss is shown, the title is asked for, and the table goes back to text", async ({ page }) => {
    const editor = await openWork(page);
    const first = line(page, "Gredica | Broj");
    await first.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await first.click({ position: { x: 20, y: 10 } });
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+End");
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toMatch(/Gredica \| Broj\s+Sjeverna \| 2/u);
    await page.keyboard.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Pretvori u…" }).click();
    await kinds(page).getByRole("menuitem", { name: "Tablica" }).click();
    const toTable = page.getByRole("dialog", { name: "Pretvori u tablicu" });
    const losses = page.getByRole("dialog", { name: "Prije pretvaranja" });
    await expect(toTable.getByRole("status")).toHaveText("2 × 2");
    await expect(toTable).toContainText("Sav tekst ostaje.");
    await expect(toTable.getByRole("listitem")).toHaveCount(2);
    await toTable.getByRole("button", { name: "Pretvori" }).click();
    const table = editor.locator('[data-atom="table"]');
    await expect(table.locator("th")).toHaveText(["Gredica", "Broj"]);
    await expect(table.locator("td")).toHaveText(["Sjeverna", "2"]);
    await expect(table.getByRole("textbox", { name: "Naslov tablice" })).toBeFocused();
    await page.keyboard.type("Broj biljaka");
    await page.keyboard.press("Enter");
    await expect(table.locator("caption")).toContainText("Broj biljaka");

    await table.locator("td").first().click();
    await pressBarItem(page, "Više za tablicu", "Pretvori u tekst");
    await expect(losses).toContainText("bez potvrđenog izvora");
    await losses.getByRole("button", { name: "Pretvori" }).click();
    await expect(table).toHaveCount(0);
    await expect(line(page, "Broj biljaka")).toHaveCount(1);
    await expect(line(page, "Sjeverna | 2")).toHaveCount(1);
    await expect(editor).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(table.locator("caption")).toContainText("Broj biljaka");
  });

  test("the keyboard alone: from the command list to the new kind, which is also said", async ({ page }) => {
    const editor = await openWork(page);
    await line(page, "Metoda").click();
    await page.keyboard.press("Control+k");
    await page.keyboard.type("Pretvori u");
    await expect(page.getByRole("option", { name: "Pretvori u…" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(kinds(page)).toBeVisible();
    for (let i = 0; i < 12 && !(await kinds(page).getByRole("menuitem", { name: "Poglavlje", exact: true }).evaluate((el) => el === el.ownerDocument.activeElement)); i += 1) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(editor.locator("h2").filter({ hasText: "Metoda" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Pretvoreno u: Poglavlje." })).toHaveCount(1);
    await expect(editor).toBeFocused();
  });

  test("text that was not typed here keeps its record: it does not go into a table", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const editor = await openWork(page);
    await line(page, "Kraj rada.").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.evaluate(() => navigator.clipboard.writeText("Ogledni | redak"));
    await page.keyboard.press("Control+v");
    const pasted = line(page, "Ogledni | redak");
    const offer = page.locator("[data-paste-what]");
    await expect(offer).toBeVisible();
    await pasted.click({ position: { x: 20, y: 10 } });
    // The paste offer stays put as the sheet scrolls. Open the text menu over it.
    const above = await page.locator("[data-paste-offers]").getAttribute("data-at") === "top";
    await pasted.evaluate((el, top) => el.scrollIntoView({ block: top ? "start" : "center", behavior: "instant" }), above);
    await page.keyboard.press("Shift+F10");
    await expect(offer).toBeVisible();
    await page.getByRole("menuitem", { name: "Pretvori u…" }).click();
    await kinds(page).getByRole("menuitem", { name: "Tablica" }).click();
    await expect(page.getByRole("dialog", { name: "To se ne može pretvoriti" })).toContainText("bez potvrđenog izvora");
    await page.getByRole("button", { name: "U redu" }).click();
    await expect(editor.locator('[data-atom="table"]')).toHaveCount(0);
  });

  test("without a connection the conversion is kept on this device, and a conflict leaves it as it is", async ({ page, context }) => {
    const editor = await openWork(page);
    await context.setOffline(true);
    await menuOn(page, "Metoda");
    await page.getByRole("menuitem", { name: "Pretvori u…" }).click();
    await kinds(page).getByRole("menuitem", { name: "Poglavlje", exact: true }).click();
    const converted = editor.locator("h2").filter({ hasText: "Metoda" });
    await expect(converted).toBeVisible();
    await expect.poll(() => page.evaluate(markJournal, "CONFLICT"), { timeout: 15_000 }).toBeGreaterThan(0);
    await context.setOffline(false);
    await page.reload();
    await expect(page.getByText("Rad na poslužitelju razlikuje se od teksta na ovom uređaju.", { exact: false })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".ProseMirror h2").filter({ hasText: "Metoda" })).toHaveCount(1);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the list of kinds fits the screen and turns a line into a quote", async ({ page }) => {
    const editor = await openWork(page);
    await line(page, "Metoda").tap();
    // A long press arrives as this event.
    await line(page, "Metoda").evaluate((el) => {
      const { x, y } = el.getBoundingClientRect();
      el.dispatchEvent(new MouseEvent("contextmenu", { clientX: x + 20, clientY: y + 10, bubbles: true, cancelable: true }));
    });
    await page.getByRole("menuitem", { name: "Pretvori u…" }).tap();
    const box = (await kinds(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(56); // Under the page's own top bar.
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    await kinds(page).getByRole("menuitem", { name: "Izdvojeni citat" }).tap();
    await expect(editor.locator('p[data-block="quote"]')).toHaveCount(1);
  });
});

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`from the command list at ${width}px: a table says its measures go, and lines framed by | become one`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const editor = await openWork(page, measured, 5);
    await setTheme(page, "dark");
    const run = async (name: string) => {
      await page.keyboard.press("Control+k");
      await page.getByRole("combobox", { name: "Pretraži naredbe" }).fill(name);
      await expect(page.getByRole("option", { name }).first()).toBeVisible();
      await page.keyboard.press("Enter");
      // On a phone a command first shows what it does, with one button to run it.
      if (width === 390) await page.getByRole("complementary", { name }).getByRole("button").click();
    };
    await line(page, "| Gredica | Broj |").click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+End");
    await run("Pretvori retke u tablicu");
    const toTable = page.getByRole("dialog", { name: "Pretvori u tablicu" });
    await expect(toTable.getByRole("status")).toHaveText("2 × 2");
    await expect(toTable).toContainText("redak crtica ispod zaglavlja");
    await toTable.getByRole("button", { name: "Odustani" }).click();
    await expect(line(page, "| Južna | 4 |")).toHaveCount(1);

    // From one cell: the whole table is meant, never a part of it.
    await editor.locator('[data-atom="table"] td').first().click();
    await run("Pretvori u tekst");
    const losses = page.getByRole("dialog", { name: "Prije pretvaranja" });
    for (const lost of ["istaknuti redak zaglavlja", "natpis i broj tablice", "širinu i poravnanje tablice i stupaca"]) await expect(losses).toContainText(lost);
    await losses.getByRole("button", { name: "Pretvori" }).click();
    await expect(editor.locator('[data-atom="table"]')).toHaveCount(0);
    await expect(line(page, "Sjeverni\ta | b")).toHaveCount(1);
    await page.keyboard.press("Control+z");
    await expect(editor.locator('[data-atom="table"]')).toHaveCount(1);
  });
}
