// ED-08 (NF2-P3): when the server's work differs, the notice promises no decision the server cannot make yet; it
// says to export the text and contact support. Invented assignment, invented server; the conflict is set in this
// device's journal (meta.state CONFLICT), as a refused commit leaves it.
import { axe, hiddenFocus, setTheme, settle } from "./a11y/check";

import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c51";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d41";
const SCOPE = "c".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const SENTENCE = "Ogledna rečenica osam.";

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
}

async function openConflict(page: Page) {
  await server(page);
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(` ${SENTENCE}`);
  await expect.poll(() => page.evaluate(markJournal, { state: "CONFLICT" }), { timeout: 15_000 }).toBeGreaterThan(0);
  await page.reload();
  await expect(notice(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

/** In the page: sets the given fields on every work row of every journal; how many rows it set. */
async function markJournal(fields: Record<string, unknown>): Promise<number> {
  const names = (await indexedDB.databases()).map((d) => d.name).filter((n): n is string => typeof n === "string");
  let count = 0;
  for (const name of names) {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(name);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    if (db.objectStoreNames.contains("meta")) {
      count += await new Promise<number>((resolve) => {
        const tx = db.transaction("meta", "readwrite");
        const store = tx.objectStore("meta");
        let n = 0;
        store.openCursor().onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
          if (cursor === null) return;
          cursor.update({ ...cursor.value, ...fields });
          n += 1;
          cursor.continue();
        };
        tx.oncomplete = () => resolve(n);
        tx.onerror = () => resolve(0);
      });
    }
    db.close();
  }
  return count;
}

const notice = (page: Page) => page.getByText("Rad na poslužitelju razlikuje se od teksta na ovom uređaju.", { exact: false });

test.describe("ED-08 Sukob", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("the notice says what to do, and the decision is a button of its own (F4-EDI-R05)", async ({ page }) => {
    await openConflict(page);
    await expect(notice(page)).toHaveText(
      "Rad na poslužitelju razlikuje se od teksta na ovom uređaju. Tekst ostaje na uređaju i zasad se ništa ne šalje. Izvezite tekst i javite se podršci.",
    );
    await expect(page.getByText(/dok ne odlučite/)).toHaveCount(0);
    // F4-EDI-R05 deliberately changes this: the decision is offered in a dialog opened by this button, the notice stays as it was.
    await expect(page.getByRole("button", { name: "Odluči o razlici" })).toHaveCount(1);
  });

  test("ED-86: the decision dialog says honestly when the server's version cannot be read, and decides nothing", async ({ page }) => {
    await openConflict(page);
    // From here the server does not answer: neither choice can be made, and nothing is sent.
    await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ status: 503, json: { status: "unavailable" } }));
    let commits = 0;
    await page.route("**/api/v1/evidence/commit", (route) => { commits += 1; return route.fallback(); });
    await page.getByRole("button", { name: "Odluči o razlici" }).click();
    const dialog = page.getByRole("dialog", { name: "Rad na poslužitelju razlikuje se od teksta na ovom uređaju" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("alert")).toContainText("Verzija s poslužitelja trenutačno nije dostupna. Tekst ostaje na uređaju.");
    await expect(dialog.getByRole("button", { name: "Zadrži tekst s ovog uređaja" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Uzmi verziju s poslužitelja" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Zadrži obje verzije" })).toBeDisabled();
    await axe(page, test.info(), "ed86-sukob-dijalog-1280-dark");
    await dialog.getByRole("button", { name: "Zatvori" }).click();
    await expect(dialog).toHaveCount(0);
    // The notice stays and nothing was sent; that the device's journal is untouched is checked in
    // evidence-session.v3-recovery.test.ts (a paged reloaded sheet does not show the typed line reliably here).
    await expect(notice(page)).toBeVisible();
    expect(commits).toBe(0);
  });

  test("ED-86: an ended sign-in while the server's version is read says so, and decides nothing", async ({ page }) => {
    await openConflict(page);
    // The first opening went through; from here the server says the sign-in ended.
    await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ status: 401, json: { status: "unauthenticated" } }));
    let commits = 0;
    await page.route("**/api/v1/evidence/commit", (route) => { commits += 1; return route.fallback(); });
    await page.getByRole("button", { name: "Odluči o razlici" }).click();
    const dialog = page.getByRole("dialog", { name: "Rad na poslužitelju razlikuje se od teksta na ovom uređaju" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("alert")).toContainText("Prijava je istekla, pa se verzija s poslužitelja ne može pročitati.");
    await expect(dialog.getByRole("alert")).not.toContainText("trenutačno nije dostupna");
    await expect(dialog.getByRole("button", { name: "Zadrži tekst s ovog uređaja" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Uzmi verziju s poslužitelja" })).toBeDisabled();
    await axe(page, test.info(), "ed86-sukob-prijava-istekla-1280");
    await dialog.getByRole("button", { name: "Zatvori" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(notice(page)).toBeVisible();
    expect(commits).toBe(0);
  });

  test("DORADA-13: keeping both leads the choices but only a deliberate key asks for it", async ({ page }) => {
    test.setTimeout(60_000);
    await openConflict(page);
    const writes: string[] = [];
    await page.route("**/api/v1/evidence/commit", (route) => {
      writes.push("commit");
      return route.fallback();
    });
    await page.route("**/checkpoints", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      writes.push("checkpoint");
      return route.fulfill({ json: { outcome: "no_saved_revision" } });
    });
    await page.getByRole("button", { name: "Odluči o razlici" }).click();
    const dialog = page.getByRole("dialog", { name: "Rad na poslužitelju razlikuje se od teksta na ovom uređaju" });
    const both = dialog.getByRole("button", { name: "Zadrži obje verzije" });
    const server = dialog.getByRole("button", { name: "Uzmi verziju s poslužitelja" });
    const mine = dialog.getByRole("button", { name: "Zadrži tekst s ovog uređaja" });
    await expect(both).toBeEnabled();
    await settle(page);
    await expect(both).not.toBeFocused();
    await expect(server).not.toBeFocused();
    await expect(mine).not.toBeFocused();
    const background = (el: HTMLElement | SVGElement) => getComputedStyle(el).backgroundColor;
    const accent = await both.evaluate(background);
    expect(accent).not.toBe("rgba(0, 0, 0, 0)");
    expect(accent).not.toBe(await server.evaluate(background));
    expect(accent).not.toBe(await mine.evaluate(background));
    await server.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(both).toBeFocused();
    expect(writes).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("alert")).toContainText("samo član tima na čije se ime rad vodi");
    await expect(both).toHaveCount(0);
    for (const remaining of [server, mine]) {
      await expect(remaining).toBeEnabled();
      expect(await remaining.evaluate(background)).not.toBe(accent);
    }
    expect(writes).toEqual(["checkpoint"]);
  });

  for (const width of [390, 1280]) {
    for (const theme of ["dark", "light"] as const) {
      test(`axe ${width} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await openConflict(page);
        await setTheme(page, theme);
        await page.keyboard.press("Tab");
        expect(await hiddenFocus(page)).toEqual([]);
        await axe(page, test.info(), `ed08-sukob-${width}-${theme}`);
      });
    }
  }
});