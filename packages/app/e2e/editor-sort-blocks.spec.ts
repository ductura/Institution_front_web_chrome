import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

test("ED-POB-135: order the selection from Ctrl+K, replay the same ids and undo once", async ({ page, context }) => {
  test.setTimeout(120_000);
  const words = ["Šuma", "Čaj", "Žir", "Čaj"];
  const nodes = words.map((text, i) => ({
    type: "paragraph", id: "00000000-0000-4000-8000-00000000040" + i, children: [{ type: "text", text, marks: [] }],
  }));
  const { editor, stored, replayed, seen } = await openClipboardWork(page, context, nodes);
  const initial = stored();
  const order = [1, 3, 0, 2];
  const sorted = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: order.map((i) => nodes[i]!) });
  const lines = editor.locator(":scope > p");
  await expect(lines).toHaveText(words);
  await lines.first().click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Control+Shift+End");
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Pretraži naredbe" });
  const label = "Poredaj odlomke ili stavke uzlazno";
  await search.fill(label);
  await page.getByRole("option", { name: label }).click();
  await expect(lines).toHaveText(order.map((i) => words[i]!));
  await expect.poll(stored, { timeout: 30_000 }).toBe(sorted);
  expect(await replayed()).toBe(sorted);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.map((event) => event.source)).not.toContain("paste");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(lines).toHaveText(words);
  await expect.poll(stored, { timeout: 30_000 }).toBe(initial);
  expect(await replayed()).toBe(initial);

  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Control+Shift+End");
  await page.keyboard.press("Control+k");
  const descending = "Poredaj odlomke ili stavke silazno";
  await search.fill(descending);
  await expect(page.getByRole("option", { name: descending })).toBeVisible();
  await search.press("Enter");
  const down = [2, 0, 1, 3];
  await expect(lines).toHaveText(down.map((i) => words[i]!));
  const reversed = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: down.map((i) => nodes[i]!) });
  await expect.poll(stored, { timeout: 30_000 }).toBe(reversed);
  expect(await replayed()).toBe(reversed);
});
