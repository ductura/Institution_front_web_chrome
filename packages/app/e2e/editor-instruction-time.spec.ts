import { axe } from "./a11y/check";
import { startWithEditorPanel } from "./open-editor-panel";
import { NOTICE_TEMPLATE_VERSION } from "../../../src/components/student/obavijest/notice-fingerprint";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

// EF-230: the estimate belongs to the teacher's instructions in Pregled, independent of the work and its word limits.
const long = "Opišite vrt.\n" + "vrt ".repeat(208) + "Č".repeat(120);
for (const [width, instructions, expected] of [
  [1440, "Opišite vrt.", "1 minuta"],
  [390, long, "2 minute"],
  [400, long, "2 minute"],
  [400, "… — !", null],
] as const) {
  test("instruction reading time at " + width + " px, " + (expected ?? "no words"), async ({ page, context }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/v1/student/assignments/*/notice", route => {
      const assignmentId = new URL(route.request().url()).pathname.split("/").at(-2);
      return route.fulfill({ json: {
        assignmentId, versionNo: 1, templateVersion: NOTICE_TEMPLATE_VERSION, title: "Ogledni seminar o vrtu",
        instructions, workType: "seminar_paper", opensAt: "2025-11-02T08:00:00.000Z",
        dueAt: "2099-12-15T22:59:00.000Z", aiPolicy: "prohibited", aiPurposes: [], evidenceProfile: "basic",
        wordMin: 1500, wordMax: 3000, readAt: null, acknowledgedAt: "2025-11-03T09:20:00.000Z",
      } });
    });
    await page.route("**/api/v1/student/assignments/*/rubric", route => route.fulfill({ json: {
      version: 1, criteria: [{ id: "k1", title: "Jasnoća argumenta", levels: [
        { label: "Početno", descriptor: "Tvrdnja" }, { label: "Dobro", descriptor: "Tvrdnja i dokaz" },
        { label: "Izvrsno", descriptor: "Tvrdnja, dokaz i obrazloženje" },
      ] }],
    } }));
    // The assignment must still be readable if the separate writing-pace service is down.
    await page.route("**/api/v1/student/assignments/*/writing-pace", route =>
      route.fulfill({ status: 503, json: { code: "unavailable" } }));
    await startWithEditorPanel(page);
    await openClipboardWork(page, context, undefined, width <= 400 ? "2100-01-03T10:00:00.000Z" : undefined);
    const drawer = page.getByRole("dialog", { name: "Bočni panel" });
    if (width <= 400) {
      await page.locator('[data-student-dock=""] [data-dock="sources"]').press("Enter");
      await expect(drawer).toBeVisible();
    }
    await (width <= 400 ? drawer : page).getByRole("tab", { name: /^Pregled/u }).click();
    await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
    const tools = page.getByRole("dialog", { name: "Svi alati pregleda" });
    await tools.getByRole("button", { name: "Upute", exact: true }).click();
    const card = tools.locator("[data-upute]");
    // E01: all assignment details are reachable without leaving the editor.
    await expect(card.getByTestId("rubric-criterion").getByText("Jasnoća argumenta", { exact: true })).toBeVisible();
    await expect(card.getByText(width <= 400 ? /Rok: .*2100/u : /Rok: .*2099/u)).toBeVisible();
    await expect(card.getByText("Opseg: 1 500–3 000 riječi", { exact: true })).toBeVisible();
    await expect(card.getByText("Alati nisu dopušteni.", { exact: true })).toBeVisible();
    const estimate = card.locator("[data-instruction-time]");
    const text = card.getByText(instructions, { exact: true });
    await expect(text).toHaveJSProperty("textContent", instructions);
    if (width === 390) {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await axe(page, info, "editor-instructions-390");
    }
    if (!expected) { await expect(estimate).toHaveCount(0); return; }
    await expect(estimate).toBeVisible();
    await expect(estimate).toHaveText("Procijenjeno vrijeme čitanja uputa – " + expected);
    await expect(text).toHaveCSS("white-space", "pre-line");
    await expect.poll(() => text.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect.poll(() => estimate.evaluate(el => {
      const box = el.getBoundingClientRect();
      return box.left >= 0 && box.right <= window.innerWidth + 1;
    })).toBe(true);
  });
}
