import type { Locator } from "@playwright/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test, type Page } from "./fixtures/test";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 844 } });

// Like phase13-mobile, simulate the keyboard without narrowing or resizing the layout.
async function keyboardHeight(page: Page, visible: number | null) {
  await page.evaluate(height => {
    const view = window.visualViewport!;
    if (height === null) Reflect.deleteProperty(view, "height");
    else Object.defineProperty(view, "height", { configurable: true, value: height });
    view.dispatchEvent(new Event("resize"));
  }, visible);
}

async function expectTouchTarget(target: Locator) {
  // A full-size box may still be clipped by the scrolling row or covered by the keyboard.
  await expect.poll(() => target.evaluate(el => {
    const view = window.visualViewport!;
    const box = el.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    return box.width >= 44 && box.height >= 44
      && box.left >= view.offsetLeft && box.right <= view.offsetLeft + view.width
      && box.top >= view.offsetTop && box.bottom <= view.offsetTop + view.height
      && [box.left + 2, box.right - 2].every(x => el.contains(document.elementFromPoint(x, middle)));
  }), { message: String(target) }).toBe(true);
}

test("ED-POB-08: at 400 px a tap above the keyboard replaces only the shown match", async ({ page, context }) => {
  const { editor } = await openClipboardWork(page, context, [{
    type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    children: [{ type: "text", text: "Mlin melje. Mlin stoji.", marks: [] }],
  }]);
  await clickBarTool(page, "find", /^Traži/u);
  const row = page.locator("[data-find-replace]").getByRole("search");
  const query = row.getByRole("searchbox", { name: "Traži…" });
  const replacement = row.getByRole("textbox", { name: "Zamijeni s" });
  const one = row.getByRole("button", { name: "Zamijeni", exact: true });
  const all = row.getByRole("button", { name: "Zamijeni sve", exact: true });

  await query.tap();
  await expect(query).toBeFocused();
  await keyboardHeight(page, 438);
  try {
    await expectTouchTarget(query);
    await page.keyboard.insertText("Mlin");
    await expect(row.getByRole("status")).toHaveText("1 od 2");
    await expectTouchTarget(replacement);
    await replacement.tap();
    await expect(replacement).toBeFocused();
    await page.keyboard.insertText("Vodenica");

    // Programmatic scrolling alone would also work with overflow: hidden.
    await expect(row).toHaveCSS("overflow-x", /^(auto|scroll)$/);
    await one.evaluate(el => el.scrollIntoView({ block: "nearest", inline: "center" }));
    await expect(replacement).toBeFocused();
    await expectTouchTarget(one);
    await expectTouchTarget(all);
    await one.tap();
    await expect(editor.locator(":scope > p").first()).toHaveText("Vodenica melje. Mlin stoji.");
    await expect(row.getByRole("status")).toHaveText("Zamijenjeno: 1.");
  } finally {
    await keyboardHeight(page, null);
  }
});
