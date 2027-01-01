// What a student sets on the work's screen and finds again after a reload: the layout of the contents (A, B, C), the
// theme of the sheet apart from the app's theme, and the institution's citation style with its Lektin profil; and the
// screen's sides at four widths, pinned or as drawers. Every value is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import vectors from "../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { axe } from "./a11y/check";
import { pickAllTool } from "./fixtures/bar-tool";
import { openDraft } from "./fixtures/editor-draft";
import { expect, test, type Page } from "./fixtures/test";

const rail = (page: Page) => page.getByRole("complementary", { name: "Struktura rada" });
const panel = (page: Page) => page.getByRole("complementary", { name: "Bočni panel" });
const sheet = (page: Page) => page.locator("article[data-sheet-theme]").first();

// No skipGuide here: openDraft has closed the guide for good, and waiting for one that does not come costs 5 s.
async function reload(page: Page) {
  await page.reload();
  await expect(sheet(page).locator('.ProseMirror[contenteditable="true"]')).toBeVisible({ timeout: 20_000 });
}

// ED-POB-69: "Prikaz" opens the one window of view modes; the left column's layout is chosen in it.
async function openView(page: Page) {
  await page.locator("details[data-rail-view] > summary").click();
  return page.getByRole("dialog", { name: "Prikaz i čitanje" });
}

test.describe("the contents' layouts", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const [layout, name] of [["b", "Kartice"], ["c", "Dvije razine"], ["a", "Popis"]] as const) {
    test(`layout ${layout.toUpperCase()} is chosen in the panel's settings and stays after a reload`, async ({ page }, info) => {
      await openDraft(page);
      // Start from another layout, so the choice below is a change also for the default one.
      const view = await openView(page);
      await view.getByLabel("Raspored lijevog stupca").selectOption(layout === "a" ? "b" : "a");
      await view.getByRole("button", { name: "Sadržaj i komentari" }).click();
      const dialog = page.getByRole("dialog", { name: "Prilagodi panel", exact: true });
      await dialog.getByLabel("Raspored", { exact: true }).selectOption({ label: name });
      await dialog.getByRole("button", { name: "Gotovo" }).click();
      await expect(dialog).toBeHidden();

      await reload(page);
      // The layouts differ in how the structure, the notes and the history are reached: folds, tabs, rows of their own.
      const shape = { a: 'details[data-rail-group="structure"]', b: '[role="tablist"][aria-label="Struktura rada"]', c: '[data-rail-open="structure"]' };
      for (const [value, selector] of Object.entries(shape)) {
        await expect(rail(page).locator(selector), `shape of layout ${value}`).toHaveCount(value === layout ? 1 : 0);
      }
      const reopened = await openView(page);
      await expect(reopened.getByLabel("Raspored lijevog stupca")).toHaveValue(layout);
      await page.keyboard.press("Escape");
      await axe(page, info, `layout-${layout}`);
    });
  }
});

test.describe("the sheet's theme", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("is chosen apart from the app's theme and stays after a reload", async ({ page }) => {
    await openDraft(page);
    const app = await page.locator("html").getAttribute("data-theme");
    const paper = async (value: "light" | "dark") => {
      await pickAllTool(page, /^Prikaz i čitanje$/u);
      const settings = page.getByRole("dialog", { name: "Prikaz i čitanje", exact: true });
      await settings.getByRole("combobox", { name: "Papir", exact: true }).selectOption(value);
      await settings.getByRole("button", { name: "Gotovo", exact: true }).click();
      await expect(settings).toBeHidden();
    };
    const colors: string[] = [];
    for (const value of ["dark", "light"] as const) {
      await paper(value);
      await reload(page);
      await expect(sheet(page)).toHaveAttribute("data-sheet-theme", value);
      await expect(page.locator("html")).toHaveAttribute("data-theme", app!);
      colors.push(await sheet(page).evaluate((el) => getComputedStyle(el).backgroundColor));
    }
    expect(colors[0], "the dark sheet has another paper than the light one").not.toBe(colors[1]);

    // The other way round: the app's theme changes and the sheet keeps its own.
    await page.getByRole("button", { name: /^Prebaci na (?:svijetlu|tamnu) temu$/u }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", app!);
    await expect(sheet(page)).toHaveAttribute("data-sheet-theme", "light");
  });
});

test.describe("the institution's citation style", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  /** The work opened with the contract's own answer: APA set by the institution, the profile and FPZG inherited as defaults. */
  async function openWithInstitutionStyle(page: Page) {
    const answer = structuredClone((vectors as { route: string; name: string; response: { body?: unknown } }[])
      .find((v) => v.route === "settings.values.get" && v.name === "institution-editor")!.response.body) as { values: unknown[] };
    await openDraft(page);
    await page.route((url) => url.pathname === "/api/v1/settings/values" && url.searchParams.get("level") === "institution", (route) => route.fulfill({ json: answer }));
    const check = async (style: string) => {
      await pickAllTool(page, /^Stil citiranja$/u);
      const dialog = page.getByRole("dialog", { name: "Stil citiranja", exact: true });
      await expect(dialog.getByRole("combobox", { name: "Oblik navoda" })).toHaveValue(style);
      await expect(dialog.getByRole("combobox", { name: "Oblik navoda" })).toBeDisabled();
      await expect(dialog).toContainText("FPZG – opći akademski rad");
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    };
    await check("APA");
    return { answer, check };
  }

  test("and its Lektin profil come from the server and are the same after a reload", async ({ page }) => {
    const { check } = await openWithInstitutionStyle(page);
    await reload(page);
    await check("APA");
  });

  test("is the server's: without the institution's own value the inherited one shows", async ({ page }) => {
    const { answer, check } = await openWithInstitutionStyle(page);
    answer.values = [];
    await reload(page);
    await check("FPZG");
  });
});

test.describe("the screen's sides", () => {
  // The student's work pins the contents above 1090 px and the tools above 920 px; at 760 px and below the dock opens both.
  for (const [width, pinnedRail, pinnedPanel] of [[1250, true, true], [1050, false, true], [760, false, false], [640, false, false]] as const) {
    test(`at ${width} px the contents and the tools are pinned or open as drawers, and focus comes back`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 800 });
      await startWithEditorPanel(page);
      await openDraft(page);
      await expect(page.locator('dialog[data-drawer-side][open]')).toHaveCount(0);
      await expect(rail(page).filter({ visible: true })).toHaveCount(pinnedRail ? 1 : 0);
      await expect(panel(page).filter({ visible: true })).toHaveCount(pinnedPanel ? 1 : 0);

      // Nothing runs off the side, and the sheet has the room between the pinned sides.
      expect(await page.evaluate(() => document.documentElement.scrollWidth), "no horizontal scroll").toBeLessThanOrEqual(width);
      const paper = (await sheet(page).boundingBox())!;
      const left = pinnedRail ? await rail(page).boundingBox() : null;
      const right = pinnedPanel ? await panel(page).boundingBox() : null;
      expect(paper.x).toBeGreaterThanOrEqual(left ? left.x + left.width : 0);
      expect(paper.x + paper.width).toBeLessThanOrEqual(right ? right.x : width);
      await axe(page, info, `sides-${width}`);

      const contents = page.getByRole("button", { name: pinnedRail ? "Prikaži ili sakrij sadržaj" : "Sadržaj i alati", exact: true });
      if (pinnedRail) {
        await expect(contents).toHaveAttribute("aria-expanded", "true");
        await contents.click();
        await expect(rail(page).filter({ visible: true })).toHaveCount(0);
        await expect(contents).toHaveAttribute("aria-expanded", "false");
        await contents.click();
        await expect(rail(page)).toBeVisible();
      } else {
        await expect(contents).toHaveAttribute("aria-expanded", "false");
        await contents.click();
        const drawer = page.locator('dialog[data-drawer-side="left"][open]');
        await expect(drawer.getByRole("button", { name: "Literatura", exact: true })).toBeVisible();
        await axe(page, info, `contents-drawer-${width}`);
        await page.keyboard.press("Escape");
        await expect(drawer).toHaveCount(0);
        await expect(contents).toBeFocused();
      }

      if (pinnedPanel) {
        const tools = page.getByRole("button", { name: "Prikaži ili sakrij alate", exact: true });
        await expect(tools).toHaveAttribute("aria-expanded", "true");
        await panel(page).getByRole("tab", { name: "Izvori" }).click();
        await expect(panel(page).getByRole("tab", { name: "Izvori" })).toHaveAttribute("aria-selected", "true");
        await tools.click();
        await expect(panel(page).filter({ visible: true })).toHaveCount(0);
        await tools.click();
        await expect(panel(page)).toBeVisible();
      } else {
        const sources = page.locator('[data-student-dock=""] [data-dock="sources"]');
        await sources.click();
        const drawer = page.locator('dialog[data-drawer-side="right"][open]');
        await expect(drawer.getByRole("tab", { name: "Izvori" })).toHaveAttribute("aria-selected", "true");
        await axe(page, info, `tools-drawer-${width}`);
        // The backdrop is what is left of the screen above the sheet.
        const box = (await drawer.boundingBox())!;
        expect(box.y, "room above the sheet").toBeGreaterThan(20);
        await page.mouse.click(width / 2, 10);
        await expect(drawer).toHaveCount(0);
        await expect(sources).toBeFocused();
      }
    });
  }
});

test.describe("leaving a tool", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("Esc from the search, the shortcuts and the text's menu puts the focus back in the text", async ({ page }) => {
    await openDraft(page);
    const editor = sheet(page).locator('.ProseMirror[contenteditable="true"]');
    const tools = [
      ["Control+f", page.getByRole("search", { name: "Traži" })],
      ["Control+/", page.getByRole("dialog")],
      ["Shift+F10", page.getByRole("menu")],
    ] as const;
    for (const [keys, tool] of tools) {
      await editor.click();
      await page.keyboard.press(keys);
      await expect(tool, keys).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(tool, keys).toBeHidden();
      await expect(editor, `focus after ${keys}`).toBeFocused();
    }
  });
});
