// ED-POB-71 (E3): "Prikaz, Drugi dio rada" shows another part of the same work beside the place of writing, read only.
// Reading, selecting and trying to type there leaves no event in the writing record. Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
let next = 100;
const id = () => `00000000-0000-4000-8000-000000000${next++}`;
const words = (text: string) => [{ type: "text", text, marks: [] as object[] }];
const chapter = (title: string, start: string) => [
  { type: "heading", id: id(), level: 1, children: words(title) },
  ...Array.from({ length: 9 }, (_, n) => ({ type: "paragraph", id: id(), children: words(`${start}, odlomak ${n + 1}. Vrt uz potok zalijeva se dvaput tjedno, a gredice se obilaze svako jutro i bilježe u dnevnik.`) })),
];
const document = {
  ...FIXTURE_V4,
  sources: [],
  nodes: [
    ...chapter("Uvod", "Uvodni dio"),
    { type: "paragraph", id: id(), children: [...words("Više o tome piše u "), { type: "text", text: "vrtnom", marks: [{ type: "link", href: "https://primjer.invalid/vrt" }] }, ...words(" priručniku.")] },
    ...chapter("Metoda", "Opis metode"),
    { type: "table", id: id(), rows: [["Gredica", "Broj"], ["Sjeverna", "2"]], header: true, stripes: false, landscape: false, title: "Gredice", source: "izrada autora" },
    ...chapter("Rasprava", "Rasprava o vrtu"),
  ],
};

async function openWork(page: Page) {
  const jcs = canonicalizeJcs(document);
  const fake = generatedServer("puno");
  const records: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    // The comments and requests are read by POST from time to time; everything else that is sent counts.
    if (request.method() !== "GET" && !path.endsWith("/list")) records.push(`${request.method()} ${path}`);
    if (path === "/api/v1/evidence/commit") return;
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
  return { editor, records };
}

/** Everything this browser keeps of the work: the text, the journal of the writing record and what waits to be sent. */
const kept = (page: Page) => page.evaluate(async () => {
  const wait = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const plain = (_key: string, value: unknown) => value instanceof CryptoKey ? "key" : value instanceof ArrayBuffer ? [...new Uint8Array(value)] : value;
  const all: string[] = [];
  for (const { name } of await indexedDB.databases()) {
    const db = await wait(indexedDB.open(name!));
    for (const store of db.objectStoreNames) {
      const records = await wait(db.transaction(store).objectStore(store).getAll());
      all.push(`${name}/${store} ${JSON.stringify(records, plain)}`);
      // Compare the exact bytes as before and independently check the written text.
      if (name?.startsWith("ductus-journal-v1-") && store === "snapshots") {
        const snapshots = await Promise.all(records.map(row => window.readTestRow(db, store, row)));
        all.push(`${name}/documents ${JSON.stringify(snapshots, plain)}`);
      }
    }
    db.close();
  }
  return all.sort();
});

const second = (page: Page) => page.locator("[data-split-view]");
const openSecond = async (page: Page) => {
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /Drugi dio rada/u }).click();
  await expect(second(page)).toBeVisible();
};

/** Writes a sentence, opens the view, goes to a place in it and tries to undo: the text and what is kept stay the same. */
async function undoFrom(page: Page, places: readonly ((pane: Locator) => Promise<void>)[]) {
  const { editor, records } = await openWork(page);
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Prva dopuna.");
  await expect.poll(async () => JSON.stringify(await kept(page))).toContain("Prva dopuna.");
  await openSecond(page);
  // ED-POB-10.b: the place of that sentence goes to the server once the writing rests; it is not part of what follows.
  await expect.poll(() => records.some((r) => r.endsWith("/editing-place")), { timeout: 10_000 }).toBe(true);
  await page.waitForTimeout(2500); // the save after the last letter is over
  const [before, sent, written] = [await kept(page), records.length, await editor.innerHTML()];
  for (const go of places) {
    await go(second(page));
    for (const key of ["Control+z", "Control+y", "Control+Shift+z"]) await page.keyboard.press(key);
    expect(await editor.innerHTML()).toBe(written);
  }
  await page.waitForTimeout(2500);
  expect(await kept(page)).toEqual(before);
  expect(records.slice(sent)).toEqual([]);
  // The control: the same key in the main text does take the words back.
  await page.keyboard.press("Escape");
  await expect(second(page)).toHaveCount(0);
  await editor.locator("p").first().click();
  await page.keyboard.press("Control+z");
  await expect(editor).not.toContainText("Prva dopuna.");
}

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });

  test("reading, selecting and typing in the second view leave no event in the writing record", async ({ page }) => {
    const { editor, records } = await openWork(page);
    await editor.locator("p").first().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Prva dopuna.");
    const start = await kept(page);
    await expect.poll(async () => JSON.stringify(await kept(page))).toContain("Prva dopuna.");
    // The control: writing in the main text does change what is kept.
    expect(await kept(page)).not.toEqual(start);

    await openSecond(page);
    const pane = second(page);
    const text = pane.locator(".ProseMirror");
    const pick = pane.getByLabel("Dio rada", { exact: true });
    await expect(pick).toBeFocused();
    await expect(text).toContainText("Prva dopuna.");
    // ED-POB-10.b: the place of that sentence goes to the server once the writing rests; it is not part of what follows.
    await expect.poll(() => records.some((r) => r.endsWith("/editing-place")), { timeout: 10_000 }).toBe(true);
    await page.waitForTimeout(2500); // the save after the last letter is over
    const before = await kept(page);
    const sent = records.length;
    const written = await editor.innerHTML();

    await pick.selectOption({ label: "3 Rasprava" });
    const heading = text.getByRole("heading", { name: "Rasprava" });
    await expect(heading).toBeInViewport();
    await expect(pick).toHaveValue("2");
    await expect(text.locator("table caption")).toHaveText("Tablica 1. Gredice");

    await text.locator("p").filter({ hasText: "Rasprava o vrtu, odlomak 1." }).dblclick();
    expect(await page.evaluate(() => String(getSelection()))).not.toBe("");
    await page.keyboard.type("Ovo se ne smije upisati");
    for (const key of ["Enter", "Backspace", "Delete", "Control+b", "Control+z", "Control+Shift+z", "Control+y", "Control+c", "Control+x", "Control+v", "Control+a", "Control+v"]) await page.keyboard.press(key);
    await pick.focus();
    await page.keyboard.press("Control+z");
    await text.hover();
    await page.mouse.wheel(0, -900);
    await expect(pick).not.toHaveValue("2");
    await page.waitForTimeout(2500);

    expect(await editor.innerHTML()).toBe(written);
    expect(await kept(page)).toEqual(before);
    expect(records.slice(sent)).toEqual([]);
    await expect(text).not.toContainText("Ovo se ne smije upisati");

    // Back in the main text the person goes on where they were, and the second view follows.
    await page.keyboard.press("Escape");
    await expect(pane).toHaveCount(0);
    await openSecond(page);
    await editor.locator("p").first().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Druga dopuna.");
    await expect(text).toContainText("Druga dopuna.");
    await expect.poll(async () => JSON.stringify(await kept(page))).toContain("Druga dopuna.");
  });

  test("a copy from the second view keeps the address of a link, and Ctrl+A takes this text alone", async ({ page }) => {
    await openWork(page);
    await openSecond(page);
    const text = second(page).locator(".ProseMirror");
    const copied = async () => {
      await page.keyboard.press("Control+c");
      return page.evaluate(async () => (await (await navigator.clipboard.read())[0]!.getType("text/html")).text());
    };
    const link = text.locator("a", { hasText: "vrtnom" });
    // The copy follows the double click at once, before the browser reports the new selection.
    for (let n = 0; n < 5; n++) {
      await text.getByRole("heading", { name: "Uvod" }).click();
      await page.waitForTimeout(600); // the next click is not a third one
      await link.dblclick();
      expect(await copied()).toContain('href="https://primjer.invalid/vrt"');
    }
    // From one selection straight to another, copied before the browser reports it: exactly the new word, not the older one.
    const metoda = text.locator("p", { hasText: "Opis metode, odlomak 1." });
    const select = (word: string, copy: boolean) => metoda.evaluate((p: HTMLElement, { word, copy }) => {
      const node = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode()!;
      const start = node.textContent!.indexOf(word);
      p.ownerDocument.getSelection()!.setBaseAndExtent(node, start, node, start + word.length);
      return copy && p.ownerDocument.execCommand("copy");
    }, { word, copy });
    const plain = () => page.evaluate(() => navigator.clipboard.readText());
    await metoda.click();
    await select("odlomak", false);
    await page.waitForTimeout(600);
    await page.keyboard.press("Control+c");
    expect(await plain()).toBe("odlomak");
    expect(await select("gredice", true)).toBe(true);
    expect(await plain()).toBe("gredice");
    await page.keyboard.press("Control+a");
    const all = await copied();
    expect(all).toContain("Rasprava o vrtu, odlomak 9.");
    expect(all).toContain('href="https://primjer.invalid/vrt"');
    expect(all).not.toContain("Spremljeno");
    expect(all).not.toContain("Drugi dio rada");
  });

  test("undo from the places of the column that are not controls leaves the main text alone", async ({ page }) => {
    await undoFrom(page, [
      (pane) => pane.getByRole("heading", { name: "Drugi dio rada", exact: true }).click(),
      (pane) => pane.getByText("Samo za čitanje.").click(),
      (pane) => pane.locator("article").click({ position: { x: 4, y: 40 } }),
    ]);
  });

  test("a column made a drawer by a narrower window gives the focus back to where it was opened", async ({ page }) => {
    await openWork(page);
    await openSecond(page);
    await expect(second(page).getByLabel("Dio rada", { exact: true })).toBeFocused();
    await page.setViewportSize({ width: 1100, height: 900 });
    await expect(page.getByRole("dialog", { name: "Drugi dio rada", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(second(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.document.activeElement?.tagName)).toBe("BUTTON");
  });

  test("the keyboard alone reads the second view, and it has no axe finding in either theme", async ({ page }, info) => {
    const { editor } = await openWork(page);
    // The sheet gets smaller beside the column; the paragraph with the caret stays where it was, also after closing.
    const own = editor.locator("p").filter({ hasText: "Opis metode, odlomak 5." });
    await own.click();
    const place = () => own.evaluate((element) => element.getBoundingClientRect().top);
    const start = await place();
    const same = () => expect.poll(async () => Math.abs(await place() - start)).toBeLessThan(6);
    await openSecond(page);
    await same();
    await page.keyboard.press("Escape");
    await expect(second(page)).toHaveCount(0);
    await same();
    await openSecond(page);
    const pane = second(page);
    const box = pane.locator("[data-work-scroll]");
    await pane.getByLabel("Dio rada", { exact: true }).press("Tab");
    await expect(pane.getByRole("textbox", { name: "Drugi dio rada, tekst samo za čitanje" })).toBeFocused();
    const top = await box.evaluate((element) => element.scrollTop);
    await page.keyboard.press("PageDown");
    await expect.poll(() => box.evaluate((element) => element.scrollTop)).toBeGreaterThan(top);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `second-view-${theme}`);
    }
    const [sheet, column] = [await editor.boundingBox(), await pane.boundingBox()];
    expect(sheet!.x + sheet!.width).toBeLessThanOrEqual(column!.x);
    expect(await page.evaluate(() => window.document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  });
});

for (const [width, height] of [[1440, 900], [1280, 800]] as const) test.describe(`at ${width}`, () => {
  test.use({ viewport: { width, height } });

  test("the structure steps aside for the second view, comes back when asked for, and nothing is cut", async ({ page }) => {
    const { editor } = await openWork(page);
    const left = page.locator('[data-side-toggle="left"]');
    const rail = page.getByRole("complementary", { name: "Struktura rada", exact: true });
    const stage = page.locator("main").filter({ has: editor });
    const same = async (open: boolean) => {
      await expect(rail).toHaveCount(open ? 1 : 0);
      await expect(left).toHaveAttribute("aria-expanded", String(open));
    };
    /** The whole sheet is in sight between its neighbours, and nothing scrolls sideways. */
    const whole = () => expect.poll(async () => {
      const [paper, room, column] = [await stage.locator("article.sheet").boundingBox(), await stage.boundingBox(), await second(page).boundingBox()];
      const from = await rail.count() ? (await rail.boundingBox())! : { x: 0, width: 0 };
      const sideways = await stage.evaluate((element) => element.scrollWidth > element.clientWidth || window.document.documentElement.scrollWidth > window.innerWidth);
      return !sideways && from.x + from.width <= room!.x + 1 && paper!.x >= room!.x - 1 && paper!.x + paper!.width <= room!.x + room!.width + 1
        && room!.x + room!.width <= column!.x + 1 && column!.x + column!.width <= width;
    }).toBe(true);
    const sides = () => page.evaluate(() => localStorage.getItem("ductura.editor.sides.v1"));

    // The paragraph with the caret stays where it was, however the sheet is scaled for the room it has.
    const own = editor.locator("p").filter({ hasText: "Opis metode, odlomak 5." });
    await own.click();
    const place = () => own.evaluate((element) => element.getBoundingClientRect().top);
    const at = await place();
    const still = () => expect.poll(async () => Math.abs(await place() - at)).toBeLessThan(6);

    await same(true);
    const start = await sides();
    await openSecond(page);
    await same(false);
    await whole();
    await still();
    expect(await sides()).toBe(start);
    // Its own button brings it back beside the sheet and the second view, and keeps the focus.
    await left.focus();
    await page.keyboard.press("Enter");
    await same(true);
    await expect(left).toBeFocused();
    await whole();
    await still();
    await second(page).getByRole("button", { name: "Zatvori drugi dio rada" }).click();
    await same(true);
    await still();
    // Switches that follow one another at once, before the sheet has settled, hold the same place too.
    await openSecond(page);
    for (const pause of [0, 20, 60, 100, 0]) {
      await left.evaluate((button: HTMLElement, wait) => new Promise<void>((done) => { button.click(); setTimeout(() => { button.click(); done(); }, wait); }), pause);
      await still();
    }
    await second(page).getByRole("button", { name: "Zatvori drugi dio rada" }).evaluate((close: HTMLElement) => {
      window.document.querySelector<HTMLElement>('[data-side-toggle="left"]')!.click();
      return new Promise<void>((done) => { setTimeout(() => { close.click(); done(); }, 40); });
    });
    await same(true);
    await still();
    await openSecond(page);
    await same(false);
    await page.keyboard.press("Escape");
    await expect(second(page)).toHaveCount(0);
    await same(true);
    await expect.poll(() => page.evaluate(() => window.document.activeElement?.tagName)).toBe("BUTTON");
  });
});

test.describe("on a narrow window", () => {
  test.use({ viewport: { width: 1100, height: 900 } });

  test("undo in the drawer leaves the main text alone, from the moment it opens", async ({ page }) => {
    const drawer = page.getByRole("dialog", { name: "Drugi dio rada", exact: true });
    await undoFrom(page, [
      () => expect(drawer.getByRole("button", { name: "Zatvori drugi dio rada" })).toBeFocused(),
      (pane) => pane.getByText("Samo za čitanje.").click(),
    ]);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the second view is a drawer over the text, and closing it returns to the text", async ({ page }, info) => {
    const { editor, records } = await openWork(page);
    await openSecond(page);
    const drawer = page.getByRole("dialog", { name: "Drugi dio rada", exact: true });
    await expect(drawer).toBeVisible();
    await expect(page.locator("section[data-split-view]")).toHaveCount(0);
    const sent = records.length;
    await drawer.getByLabel("Dio rada", { exact: true }).selectOption({ label: "3 Rasprava" });
    await expect(drawer.getByRole("heading", { name: "Rasprava" })).toBeInViewport();
    await axe(page, info, "second-view-phone");
    expect((await drawer.boundingBox())!.width).toBeLessThanOrEqual(390);
    await drawer.getByRole("button", { name: "Zatvori drugi dio rada" }).click();
    await expect(drawer).toHaveCount(0);
    await expect(editor).toBeVisible();
    expect(records.slice(sent)).toEqual([]);
  });
});
