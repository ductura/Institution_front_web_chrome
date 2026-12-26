import { expect, test } from "./fixtures/test";
import { longWork, openInEditor } from "./fixtures/long-work";
import { storageKey } from "../src/host/editor/left/left-model";

for (const action of ["Obriši", "Vrati u tekst"]) {
  test(`IDE-B11: ${action} keeps a snippet added in a second tab before the storage event`, async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const first = { id: "first", text: "Stari isječak", at: "t1" };
    const later = { id: "later", text: "Novi isječak", at: "t2" };
    await page.addInitScript((item) => {
      const key = "ductura.editor.left.stash:" + location.pathname.split("/").pop();
      localStorage.setItem(key, JSON.stringify([item]));
      window.addEventListener("storage", (e) => {
        if (e.key === key) e.stopImmediatePropagation();
      }, true);
    }, first);
    const editor = await openInEditor(page, (await longWork()).document);
    const key = storageKey("stash", new URL(page.url()).pathname.split("/").pop()!);
    const section = page.locator('details[data-rail-section="stash"]').first();
    const group = page.locator('details[data-rail-group="notes"]').first();
    if (await group.isVisible() && await group.getAttribute("open") === null) await group.locator(":scope > summary").click();
    if (await section.getAttribute("open", { timeout: 3000 }) === null) await section.locator(":scope > summary").click();
    const row = section.getByRole("listitem").filter({ hasText: first.text });
    await expect(row).toBeVisible();
    const second = await context.newPage();
    await second.route("**/stash-fixture", route => route.fulfill({ contentType: "text/html", body: "<title>Druga kartica</title>" }));
    await second.goto(new URL("/stash-fixture", page.url()).href);
    await second.evaluate(({ key, later }) => {
      const previous = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key, JSON.stringify([later, ...previous]));
    }, { key, later });
    await page.bringToFront();
    await row.getByRole("button", { name: action, exact: true }).click();
    expect(await second.evaluate(k => JSON.parse(localStorage.getItem(k)!), key)).toEqual([later]);
    await expect(section.getByText(later.text)).toBeVisible();
    if (action === "Vrati u tekst") await expect(editor).toContainText(first.text);
    else await expect(editor).not.toContainText(first.text);
    await second.close();
  });
}
