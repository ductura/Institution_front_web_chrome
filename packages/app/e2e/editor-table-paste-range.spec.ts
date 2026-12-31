import { mkdirSync } from "node:fs";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { setTheme, settle } from "./a11y/check";
import { openClipboardWork, putOnClipboard } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

test("ED-POB-86: cancelling leaves B3 intact, accepting expands the table in one recorded paste through undo and redo", async ({ page, context }) => {
  test.setTimeout(120_000);
  const { editor, seen, stored, replayed } = await openClipboardWork(page, context);
  const initial = stored();
  const table = editor.locator('[data-atom="table"]').first();
  const cell = table.locator('[data-row="2"][data-col="1"]');
  const third = table.locator('[data-row="2"][data-col]');
  const fourth = table.locator('[data-row="3"][data-col]');
  const changes = () => seen.filter((event) => event.json.includes('"rows"'));
  const paste = async (accept: boolean) => {
    await cell.click();
    await putOnClipboard(page, 'UzorakA\t"Raspon\nuzorka"\t12,5\r\nDrugi\t\t14,2\r\n');
    const response = page.waitForEvent("dialog", { timeout: 10_000 }).then(async (dialog) => {
      const beforeDecision = stored();
      const recorded = changes().length;
      if (accept) await dialog.accept();
      else await dialog.dismiss();
      expect(beforeDecision).toBe(initial);
      expect(recorded).toBe(0);
      return dialog;
    });
    const [dialog] = await Promise.all([response, page.keyboard.press("Control+v")]);
    expect(dialog.type()).toBe("confirm");
    expect(dialog.message()).toContain("zamijeniti");
  };
  const original = async () => {
    await expect(third).toHaveText(["Drugi Grad", "340", "9 %"]);
    await expect(fourth).toHaveCount(0);
    await expect(table.locator('[data-col="3"]')).toHaveCount(0);
    expect(stored()).toBe(initial);
  };

  await paste(false);
  await original();
  expect(changes()).toEqual([]);

  const expanded = async () => {
    await expect(third).toHaveText(["Drugi Grad", "UzorakA", "Raspon uzorka", "12,5"]);
    await expect(fourth).toHaveText(["", "Drugi", "", "14,2"]);
  };
  await paste(true);
  await expanded();
  await expect(cell).toBeFocused();
  await expect.poll(() => changes().map((event) => event.source), { timeout: 30_000 }).toEqual(["paste"]);
  expect(changes()[0]!.external).toBe("other");
  expect(changes()[0]!.json).toContain("UzorakA");
  const accepted = stored();
  expect(accepted).toContain("UzorakA");
  expect(await replayed()).toBe(accepted);

  await page.keyboard.press("Control+z");
  await expect.poll(() => changes().map((event) => event.source), { timeout: 30_000 }).toEqual(["paste", "unattributed"]);
  await original();
  expect(await replayed()).toBe(initial);

  // History restores the whole rectangle without claiming a second clipboard event.
  await page.keyboard.press("Control+y");
  await expanded();
  await expect.poll(() => changes().map(event => event.source), { timeout: 30_000 })
    .toEqual(["paste", "unattributed", "unattributed"]);
  expect(changes().map(event => event.external)).toStrictEqual(["other", undefined, undefined]);
  expect(stored()).toBe(accepted);
  expect(await replayed()).toBe(accepted);
});

test("ED-POB-86: a Word HTML column without plain text is one signed v5 paste", async ({ page, context }) => {
  test.setTimeout(120_000);
  const nodes = FIXTURE_V4.nodes.filter(node => node.type === "table" || (node.type === "paragraph" && !node.children.length));
  const { editor, seen, stored, replayed } = await openClipboardWork(page, context, nodes);
  const initial = stored();
  const table = editor.locator('[data-atom="table"]').first();
  const cell = table.locator('[data-row="2"][data-col="1"]');
  const changes = () => seen.filter(event => event.json.includes('"rows"'));
  await cell.click();
  await page.evaluate(async () => {
    const html = '<table xmlns:w="urn:schemas-microsoft-com:office:word"><tr><td><p>Žito</p></td></tr><tr><td>Mlin</td></tr></table>';
    await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }) })]);
  });
  page.once("dialog", dialog => dialog.accept());
  await page.keyboard.press("Control+v");
  await expect(table.locator('[data-row="2"][data-col]')).toHaveText(["Drugi Grad", "Žito", "9 %"]);
  await expect(table.locator('[data-row="3"][data-col]')).toHaveText(["", "Mlin", ""]);
  await expect.poll(() => changes().map(event => event.source), { timeout: 30_000 }).toEqual(["paste"]);
  expect(changes()[0]!.external).toBe("word");
  expect(stored()).toContain("Mlin");
  expect(await replayed()).toBe(stored());
  await page.keyboard.press("Control+z");
  await expect.poll(stored, { timeout: 30_000 }).toBe(initial);
  expect(changes().map(event => event.source)).toEqual(["paste", "unattributed"]);
  expect(await replayed()).toBe(initial);
});

// The reader of pasted HTML (parse5) loads with the first use of a table (editor-core table-parser.ts). Its chunk
// is known by an error code only that parser holds.
test("IDE-B6: a paste before the HTML reader has loaded changes nothing, says so, and works when tried again", async ({ page, context }) => {
  test.setTimeout(120_000);
  let offline = true;
  let asked = 0;
  await page.route("**/_next/static/**/*.js*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (!body.includes("abrupt-doctype-public-identifier")) return route.fulfill({ response, body });
    asked += 1;
    return offline ? route.abort() : route.fulfill({ response, body });
  });
  const nodes = FIXTURE_V4.nodes.filter(node => node.type === "table" || (node.type === "paragraph" && !node.children.length));
  const { editor, stored } = await openClipboardWork(page, context, nodes);
  const initial = stored();
  const table = editor.locator('[data-atom="table"]').first();
  const cell = table.locator('[data-row="2"][data-col="1"]');
  expect(asked).toBe(0);
  await cell.click();
  await expect.poll(() => asked).toBeGreaterThan(0);
  await page.evaluate(async () => {
    const html = "<table><tr><td>Žito</td></tr><tr><td>Mlin</td></tr></table>";
    await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }) })]);
  });
  await page.keyboard.press("Control+v");
  await expect(page.getByRole("alert").filter({ hasText: "Ništa nije promijenjeno" })).toBeVisible();
  await expect(cell).toHaveText("340");
  // The same paste again, once the load has given up, says that it did not load.
  await expect.poll(async () => {
    await page.keyboard.press("Control+v");
    return page.getByRole("alert").filter({ hasText: "nije se učitao" }).count();
  }).toBeGreaterThan(0);
  await expect(cell).toHaveText("340");
  expect(stored()).toBe(initial);
  // Pictures for docs/snimke/brzina-tablice are taken with SNIMKE=1.
  if (process.env.SNIMKE === "1") {
    const folder = "../../docs/snimke/brzina-tablice";
    mkdirSync(folder, { recursive: true });
    for (const width of [1440, 820, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await cell.scrollIntoViewIfNeeded();
        await settle(page);
        await page.screenshot({ path: `${folder}/nije-ucitano-${width}-${theme === "dark" ? "tamna" : "svijetla"}.png` });
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }

  offline = false;
  const before = asked;
  await table.locator('[data-row="2"][data-col="0"]').click();
  await cell.click();
  await expect.poll(() => asked).toBeGreaterThan(before);
  page.once("dialog", dialog => dialog.accept());
  await expect.poll(async () => {
    await page.keyboard.press("Control+v");
    return table.locator('[data-row="3"][data-col="1"]').count();
  }).toBeGreaterThan(0);
  await expect(table.locator('[data-row="2"][data-col]')).toHaveText(["Drugi Grad", "Žito", "9 %"]);
});
