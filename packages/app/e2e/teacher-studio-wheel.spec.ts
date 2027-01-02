import { teacherSharedHeaders } from "./fixtures/submitted-work";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { expect, test, type Page } from "./fixtures/test";

const text = "Vrt ima 15 sadnica.";
async function draft(page: Page) {
  const vectors = JSON.parse(readFileSync(
    new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8",
  )) as typeof ContractVectors;
  const profile = vectors.find(v => v.route === "profile.me.get" && v.name === "teacher-without-name")!.response.body;
  const work = vectors.find(v => v.route === "teacher.work.get" && v.name === "not-submitted-alone")!.response.body;
  if (!("documentId" in work) || !("journalScope" in profile)) throw Error("Missing teacher fixture");
  const documentId = work.documentId;
  const manuscript = JSON.parse(REVISION_ZERO_JCS);
  manuscript.nodes[0].children = [{ type: "text", marks: [], text }];
  const body = canonicalizeJcs(manuscript);
  const etag = '"' + createHash("sha256").update(body).digest("hex") + '"';
  await page.route("**/api/v1/me", r => r.fulfill({ json: { ...profile, roles: ["teacher"] } }));
  await page.route("**/api/v1/teacher/access", r => r.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/" + documentId, r => r.fulfill({ json: work }));
  await page.route("**/api/v1/teacher/works/" + documentId + "/studio", r =>
    r.fulfill({ json: { revision: 0, state: "{}", scope: profile.journalScope } }));
  await page.route("**/api/v1/teacher/works/" + documentId + "/live", r => r.fulfill({ contentType: "application/json", body, headers: teacherSharedHeaders(etag, 1) }));
  await page.goto("/aplikacija/nastavnik/rad/" + documentId);
  const sentence = page.locator("[data-node-id]").filter({ hasText: text }).first();
  await expect(sentence).toBeVisible();
  await sentence.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  return sentence;
}

function position(sentence: Awaited<ReturnType<typeof draft>>, word: string) {
  return sentence.evaluate((paragraph, term) => {
    const node = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT).nextNode()!;
    const range = document.createRange();
    const start = node.textContent!.indexOf(term);
    range.setStart(node, start);
    range.setEnd(node, start + term.length);
    const rect = range.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, word);
}

test("a long press in a teacher's actual manuscript opens the same contextual tools without posting a comment", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", r => { if (r.url().includes("/comments/create")) writes.push(r.url()); });
  const sentence = await draft(page);
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  const wheel = studio.getByRole("dialog", { name: "Kružni alati" });
  async function press(word: string) {
    const point = await position(sentence, word);
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    try {
      await expect(wheel).toBeVisible();
      await expect(wheel.locator("[data-wrclose]")).toHaveText(word);
    } finally { await page.mouse.up(); }
  }
  await press("15");
  await expect(wheel.locator("[data-wrtool=calculations]")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Studio", exact: true })).toBeHidden();
  await press("sadnica");
  await wheel.getByRole("button", { name: "Obrana uživo" }).click();
  await expect(page.locator("dialog[data-wheel]")).toHaveCount(0);
  await expect(studio.locator("#d30-title")).toHaveText("Obrana uživo");
  await expect(studio.locator(".cm-root")).toContainText(text);
  await studio.getByRole("button", { name: "Zatvori Studio" }).click();
  await expect(sentence).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  await expect(studio.getByRole("searchbox")).toBeVisible();
  await expect(wheel).toBeHidden();
  await expect(page.locator("dialog[data-wheel]")).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("the manuscript wheel leaves touch scrolling and the native selection menu alone", async ({ page }) => {
  await page.clock.install();
  const sentence = await draft(page);
  const { x, y } = await position(sentence, "sadnica");
  const point = { pointerType: "touch", isPrimary: true, clientX: x, clientY: y, button: 0 };
  for (const cancel of ["pointermove", "contextmenu", "pointercancel"]) {
    await sentence.dispatchEvent("pointerdown", point);
    await sentence.dispatchEvent(cancel, { ...point, clientY: y + 18 });
    await page.clock.fastForward(600);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
  await sentence.dispatchEvent("pointerdown", point);
  await page.clock.fastForward(600);
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await expect(studio.locator("[data-wrclose]")).toHaveText("sadnica");
  await studio.locator("[data-wrclose]").click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("Escape closes the Studio before anything in it was focused (M48)", async ({ page }) => {
  // Chromium can ignore focus() in a frame that has no focus yet; a headless run does not, so it is imitated.
  await page.addInitScript(() => {
    if (!location.pathname.endsWith("/studio60/studio.html")) return;
    let focused = false;
    window.addEventListener("focus", () => { focused = true; }, true);
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (options) { if (focused) focus.call(this, options); };
    document.hasFocus = () => focused;
  });
  await draft(page);
  await page.getByRole("button", { name: "Studio", exact: true }).first().press("Enter");
  const dialog = page.getByRole("dialog", { name: "Studio", exact: true });
  await expect(page.frameLocator('iframe[title="Ductura Studio"]').locator("#d30-title")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
