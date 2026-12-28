// ED-POB-148: only the confirmed slice reaches a work. All names and text are invented.
import type { Response } from "@playwright/test";
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import type { CommitRequest } from "./fixtures/signed-commits";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const paragraphs = FIXTURE_V4.nodes.filter((node) => node.type === "paragraph");
const chosen = "let primjer = 1;\n  primjer++;";
const file = { name: "lokalni-primjer.js", mimeType: "text/plain", buffer: Buffer.from("izostavljeno\r\n" + chosen + "\rizostavljeno") };

async function open(page: Page, nodes: typeof FIXTURE_V4.nodes = paragraphs) {
  const jcs = canonicalizeJcs({ ...FIXTURE_V4, nodes });
  const fake = generatedServer("puno");
  const points: unknown[] = [];
  const saved: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/profile-tools")) return route.fulfill({ json: { tools: ["code"] } });
    if (path.endsWith("/checkpoints") && request.method() === "POST") {
      points.push(request.postDataJSON());
      return route.fulfill({ json: { outcome: "saved", revision: 1 } });
    }
    if (path === "/api/v1/evidence/commit") {
      const sent = request.postDataJSON() as CommitRequest;
      if (sent.document) saved.push(Buffer.from(sent.document, "base64").toString("utf8"));
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return { editor, points, saved };
}

async function preview(page: Page) {
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).locator('[data-insert="codeBlock"]').click();
  const dialog = page.getByRole("dialog", { name: "Blok koda", exact: true });
  await dialog.getByRole("button", { name: "Iz datoteke" }).click();
  await dialog.locator('input[type="file"]').setInputFiles(file);
  await dialog.getByLabel("Od retka").fill("2");
  await dialog.getByLabel("Do retka").fill("3");
  await expect(dialog.getByLabel("Pregled odabranog koda")).toHaveValue(chosen);
  return dialog;
}

test("a local code range can be cancelled, then imported once with its line numbers and without the file name", async ({ page }) => {
  // IDE-B6: the language picker and preview do not need the syntax highlighter.
  const scripts: Response[] = [];
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (response.ok() && url.origin === new URL(page.url()).origin && /\.m?js$/i.test(url.pathname)) scripts.push(response);
  });
  const { editor, points, saved } = await open(page);
  await editor.locator("p").first().click();
  const before = await editor.textContent();
  const first = await preview(page);
  await first.getByRole("checkbox").check();
  await expect(first).toContainText(file.name);
  await first.getByRole("button", { name: "Odustani" }).click();
  await expect(first).toHaveCount(0);
  expect(await editor.textContent()).toBe(before);
  expect(points).toHaveLength(0);

  const dialog = await preview(page);
  await expect(dialog.getByRole("checkbox")).not.toBeChecked();
  await dialog.getByRole("combobox").selectOption("javascript");
  const beforeImport = scripts.length;
  await dialog.getByRole("button", { name: "Dodaj na kraj rada" }).click();
  await expect(dialog).toHaveCount(0, { timeout: 20_000 });
  expect(points).toEqual([{ name: "Prije uvoza", expectedRevision: 1 }]);
  const block = editor.locator("[data-code-block]");
  await expect(block).toHaveCount(1);
  expect(await block.locator("code").textContent()).toBe(chosen);
  await expect(block.locator("[data-code-title]")).toContainText("retci 2–3");
  await expect.poll(() => saved.at(-1), { timeout: 15_000 }).toContain("primjer++");
  await expect(block.locator("code .hljs-keyword").first()).toHaveText("let");
  let loaded = false;
  for (const [index, response] of scripts.entries()) {
    if (!(await response.body()).includes("highlight.js/wiki/security")) continue;
    expect(index).toBeGreaterThanOrEqual(beforeImport);
    loaded = true;
  }
  expect(loaded).toBe(true);
  const document = saved.at(-1)!;
  expect(document).not.toContain(file.name);
  expect(document).not.toContain("izostavljeno");
  expect(JSON.parse(document).nodes).toContainEqual(expect.objectContaining({
    type: "codeBlock", children: [{ type: "text", text: chosen, marks: ["imported"] }],
  }));
});

test("cancelling while the checkpoint is pending prevents a late insertion", async ({ page }) => {
  const { editor, saved } = await open(page);
  await editor.locator("p").first().click();
  const before = await editor.textContent();
  const dialog = await preview(page);
  let release!: () => void;
  const gate = new Promise<void>((done) => { release = done; });
  const path = "**/api/v1/works/*/checkpoints";
  await page.route(path, async (route) => {
    await gate;
    await route.fulfill({ json: { outcome: "saved", revision: 1 } });
  });
  const requested = page.waitForRequest(path);
  await dialog.getByRole("button", { name: "Dodaj na kraj rada" }).click();
  await requested;
  const answered = page.waitForResponse(path);
  try {
    await dialog.getByRole("button", { name: "Odustani" }).click();
    await expect(dialog).toHaveCount(0);
  } finally { release(); }
  await (await answered).finished();
  // Save a later edit to prove what actually reached the work after the response.
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" Naknadna dopuna.");
  await expect.poll(() => saved.at(-1), { timeout: 15_000 }).toContain("Naknadna dopuna.");
  expect(saved.join("")).not.toContain("primjer++");
  await expect(editor.locator("[data-code-block]")).toHaveCount(0);
  expect(await editor.textContent()).not.toBe(before);
});

test("importing code after a final table preserves its stored ID, cells and formatting", async ({ page }) => {
  const table = FIXTURE_V4.nodes.find((node) => node.type === "table")!;
  const original = [...paragraphs, table];
  const { editor, points, saved } = await open(page, original);
  const grid = editor.locator('[data-atom="table"]');
  await expect(grid).toContainText("Drugi Grad");
  await editor.locator("p").first().click();
  const dialog = await preview(page);
  await dialog.getByRole("button", { name: "Dodaj na kraj rada" }).click();
  await expect(dialog).toHaveCount(0, { timeout: 20_000 });
  await expect.poll(() => saved.at(-1), { timeout: 15_000 }).toContain("primjer++");
  const { nodes } = JSON.parse(saved.at(-1)!) as typeof FIXTURE_V4;
  expect(nodes).toHaveLength(original.length + 1);
  expect(nodes.at(-2)?.id).toBe(table.id);
  expect(nodes.at(-2)).toEqual(table);
  expect(nodes.at(-1)).toMatchObject({
    type: "codeBlock", children: [{ type: "text", text: chosen, marks: ["imported"] }],
  });
  expect(points).toEqual([{ name: "Prije uvoza", expectedRevision: 1 }]);
  await expect(grid).toContainText("Drugi Grad");
});
