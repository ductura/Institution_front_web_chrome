import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { openAllTools } from "./fixtures/bar-tool";
import { openInEditor } from "./fixtures/long-work";
import { expect, test } from "./fixtures/test";

test("ED-POB-100: a double click in Svi alati keeps the format for two targets until Escape", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const manuscript = {
    ...FIXTURE_V4,
    nodes: ["Uzorak", "Jedan", "Dva", "Tri"].map((text, i) => ({
      type: "paragraph", id: FIXTURE_V4.nodes[i]!.id,
      children: [{ type: "text", text, marks: i === 0 ? ["bold"] : [] }],
    })),
  };
  const sheet = await openInEditor(page, Buffer.from(canonicalizeJcs(manuscript)));
  const bold = sheet.locator("p strong");
  await expect(bold).toHaveText(["Uzorak"]);
  await bold.dblclick();
  const palette = await openAllTools(page, "Prenesi oblikovanje");
  // A single gesture at one point, not a second click on the tool after it moves to the bar.
  await palette.list.getByRole("option", { name: /^Prenesi oblikovanje$/u }).dblclick();
  await expect(palette.dialog).toBeHidden();
  await expect(page.getByText("Završite tipkom Esc.")).toBeVisible();
  await expect(sheet).toBeFocused();
  const clickWord = (word: string) => sheet.getByText(word, { exact: true }).click({ position: { x: 8, y: 10 } });
  await expect(page.locator('[data-toolbar-action="look"][aria-pressed="true"]')).toBeVisible();
  await clickWord("Jedan");
  await expect(bold).toHaveText(["Uzorak", "Jedan"]);
  await clickWord("Dva");
  await expect(bold).toHaveText(["Uzorak", "Jedan", "Dva"]);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-toolbar-action="look"][aria-pressed="true"]')).toHaveCount(0);
  await clickWord("Tri");
  await expect(bold).toHaveText(["Uzorak", "Jedan", "Dva"]);
});
