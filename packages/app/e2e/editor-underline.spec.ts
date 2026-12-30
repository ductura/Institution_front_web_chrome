import { installJournalFixture } from "./fixtures/journal";
// The same v4 work on either side of the service rollout. Reopen the bytes sent to
// evidence/commit in a clean browser context so the local journal cannot supply the mark.
import { createHash } from "node:crypto";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { allTools, openAllTools, pressTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const viewport = { width: 1920, height: 1000 };
const text = "Ogledni primjer";
const paragraph = {
  type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  children: [{ type: "text", text, marks: [] }],
};
const initial = Buffer.from(canonicalizeJcs({ schemaVersion: 4, sources: [], nodes: [paragraph] })).toString("base64");

async function openWork(page: Page, available: boolean, document = initial) {
  const fake = generatedServer("puno");
  const commits: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") {
      const body = request.postDataJSON() as { document?: string };
      if (typeof body.document === "string") commits.push(body.document);
      return;
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({
      ...(available ? { headers: { "ductura-underline": "v4" } } : {}),
      json: {
        ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
        documentHash: createHash("sha256").update(Buffer.from(document, "base64")).digest("hex"), document,
      },
    });
  });
  await page.goto(`/aplikacija${work.path}`);
  const line = page.locator('.ProseMirror[contenteditable="true"]').first().locator("p").filter({ hasText: text });
  await expect(line).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  const tools = page.locator("[data-student-tools]");
  const bold = tools.getByRole("button", { name: "Podebljano", exact: true });
  const underline = tools.getByRole("button", { name: "Podcrtano", exact: true });
  await expect(bold).toBeEnabled();
  return { line, bold, underline, commits };
}

test.use({ viewport });

test("v4 with ductura-underline persists the selected text's underline across a fresh open", async ({ page, browser, baseURL }) => {
  const { line, underline, commits } = await openWork(page, true);
  await expect(underline).toHaveAttribute("aria-pressed", "false");
  await line.click({ clickCount: 3 });
  await underline.click();
  await expect(line.locator("u")).toHaveText(text);
  await expect(underline).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => commits.length, { timeout: 30_000 }).toBeGreaterThan(0);
  const saved = commits[commits.length - 1]!;
  expect(JSON.parse(Buffer.from(saved, "base64").toString("utf8"))).toMatchObject({
    schemaVersion: 4, nodes: [{ ...paragraph, children: [{ type: "text", text, marks: ["underline"] }] }],
  });

  const fresh = await browser.newContext({ baseURL, viewport });
  await installJournalFixture(fresh);
  try {
    const again = await fresh.newPage();
    const reopened = await openWork(again, true, saved);
    await expect(reopened.line.locator("u")).toHaveText(text);
    await reopened.line.click({ clickCount: 3 });
    await again.keyboard.press("ControlOrMeta+u");
    await expect(reopened.line.locator("u")).toHaveCount(0);
    await expect(reopened.line).toHaveText(text);
  } finally {
    await fresh.close();
  }
});

test("the palette runs underline while its button stands in the bar (NAR-1)", async ({ page }) => {
  const { line, underline } = await openWork(page, true);
  await expect(underline).toBeVisible();
  await line.click({ clickCount: 3 });
  await page.keyboard.press("Control+k");
  const { search, list, dialog } = allTools(page);
  await search.fill("podcrtano");
  await expect(list.getByRole("option", { name: /^Podcrtano/ })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(line.locator("u")).toHaveText(text);
});

test("v4 without the header keeps bold available and does not offer underline", async ({ page }) => {
  const { line, bold, underline } = await openWork(page, false);
  await line.click();
  await page.keyboard.press("Control+/");
  const shortcuts = page.getByRole("dialog", { name: "Prečaci" });
  await expect(shortcuts).toBeVisible();
  await expect(shortcuts.getByText("Podcrtano", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(shortcuts).toBeHidden();
  await expect(underline).toHaveCount(0);
  await line.click({ clickCount: 3 });
  await bold.click();
  await expect(line.locator("strong, b")).toHaveText(text);
  await expect(line.locator("u")).toHaveCount(0);
  await expect(underline).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  const palette = await openAllTools(page);
  await expect(palette.list.getByRole("option", { name: /^Blok-citat/ }).first()).toBeVisible();
  // The sample's list names it, but nothing can run it: every entry of that name is disabled.
  await expect(palette.list.getByRole("option", { name: /^Podcrtano/, disabled: false })).toHaveCount(0);
});

test("Više applies underline on a phone and undo and redo keep the original bold text after resizing", async ({ page }) => {
  const marked = { ...paragraph, children: [{ type: "text", text, marks: ["bold"] }] };
  const doc = Buffer.from(canonicalizeJcs({ schemaVersion: 4, sources: [], nodes: [marked] })).toString("base64");
  const { line, bold, underline } = await openWork(page, true, doc);
  const toolbar = page.getByRole("toolbar", { name: "Oblikovanje teksta" });
  const more = toolbar.getByRole("button", { name: "Svi alati i naredbe", exact: true });
  const menu = allTools(page).dialog;
  const item = allTools(page).list.getByRole("option", { name: /^Podcrtano/ }).first();
  await expect(underline).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(underline).toBeHidden();
  await line.click({ clickCount: 3 });
  await more.click();
  await expect(item).toBeVisible();
  await expect(item).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(line.locator("u")).toHaveCount(0);

  await line.click({ clickCount: 3 });
  await more.click();
  await pressTool(page, item);
  await expect(menu).toBeHidden();
  await expect(line.locator("u")).toHaveText(text);
  await expect(line.locator("strong, b")).toHaveText(text);

  await page.setViewportSize(viewport);
  await line.click({ clickCount: 3 });
  await expect(underline).toHaveAttribute("aria-pressed", "true");
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await toolbar.getByRole("button", { name: "Poništi", exact: true }).click();
  await expect(line.locator("u")).toHaveCount(0);
  await expect(line.locator("strong, b")).toHaveText(text);
  await toolbar.getByRole("button", { name: "Ponovi", exact: true }).click();
  await expect(line.locator("u")).toHaveText(text);
  await expect(line.locator("strong, b")).toHaveText(text);
  await expect(line).toHaveText(text);
});
