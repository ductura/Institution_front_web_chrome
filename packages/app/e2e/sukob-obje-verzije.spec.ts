// ED-POB-16: another device saved a version first. The student keeps both: the server's version gets a name in the
// work's history, then the text of this device goes out as a new version on it. Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const MINE = "Rečenica s ovog uređaja";
const OTHER = "Rečenica s drugog uređaja";
const HEAD = "b".repeat(64);

const version = (first: string) => {
  const doc = structuredClone(FIXTURE_V4) as { nodes: Record<string, unknown>[] };
  doc.nodes = [{ type: "paragraph", id: "10000000-0000-4000-8000-000000000001", children: [{ type: "text", text: first, marks: [] }] }];
  return Buffer.from(canonicalizeJcs(doc)).toString("base64");
};

const hashOf = (document: string) => createHash("sha256").update(Buffer.from(document, "base64")).digest("hex");

type Server = { newer: boolean; pointAnswer: number; calls: { path: string; body: Record<string, unknown> }[] };

async function serve(page: Page): Promise<Server> {
  const state: Server = { newer: false, pointAnswer: 200, calls: [] };
  const fake = generatedServer("puno");
  let base = 0;
  let sequence = 0;
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/commit")) {
      const body = request.postDataJSON() as Record<string, unknown>;
      state.calls.push({ path: "commit", body });
      if (body.baseRevision !== base) return; // The new version's receipt is not part of this test.
      state.newer = true;
      return route.fulfill({ status: 409, json: {
        status: "stale_base", currentRevision: base + 1, documentHash: hashOf(version(OTHER)), headSegmentHash: HEAD, lastSequenceTo: sequence + 1,
      } });
    }
    if (path.endsWith("/checkpoints") && request.method() === "POST") {
      state.calls.push({ path: "point", body: request.postDataJSON() as Record<string, unknown> });
      if (state.pointAnswer !== 200) return route.fulfill({ status: state.pointAnswer, json: { status: "unavailable" } });
      return route.fulfill({ json: { outcome: "saved", revision: base + 1 } });
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    base = result.currentRevision;
    sequence = result.lastSequenceTo;
    const document = version(state.newer ? OTHER : "Zajednički početak");
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, document,
      documentHash: hashOf(document),
      ...(state.newer ? { currentRevision: base + 1, headSegmentHash: HEAD, lastSequenceTo: result.lastSequenceTo + 1 } : {}),
    } });
  });
  return state;
}

const editorOf = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();
const dialogOf = (page: Page) => page.getByRole("dialog", { name: "Rad na poslužitelju razlikuje se od teksta na ovom uređaju" });

async function toDecision(page: Page) {
  await page.goto(`/aplikacija${work.path}`);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editorOf(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(`. ${MINE}`);
  await page.getByRole("button", { name: "Odluči o razlici" }).click({ timeout: 20_000 });
  const both = dialogOf(page).getByRole("button", { name: "Zadrži obje verzije" });
  await expect(both).toBeEnabled({ timeout: 20_000 });
  return both;
}

test("both versions stay: the server's by name in the history, this device's as the new version", async ({ page }) => {
  const server = await serve(page);
  const both = await toDecision(page);
  const before = server.calls.length;
  await both.press("Enter");
  await expect(dialogOf(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
  await expect(editorOf(page)).not.toContainText(OTHER);
  await expect.poll(() => server.calls.slice(before).map(({ path }) => path), { timeout: 20_000 }).toEqual(["point", "commit"]);
  const [point, commit] = server.calls.slice(before);
  expect(point!.body).toEqual({ name: "Verzija s poslužitelja" });
  expect(commit!.body.baseRevision).toBe((server.calls[0]!.body.baseRevision as number) + 1);
  expect(Buffer.from(String(commit!.body.document), "base64").toString("utf8")).toContain(MINE);
});

test("when the server's version cannot be named, nothing changes and the student decides again", async ({ page }) => {
  const server = await serve(page);
  const both = await toDecision(page);
  server.pointAnswer = 503;
  const before = server.calls.length;
  await both.click();
  await expect(dialogOf(page).getByRole("alert")).toContainText("Odluka nije primijenjena");
  await expect(both).toBeEnabled();
  expect(server.calls.slice(before).map(({ path }) => path)).toEqual(["point"]);
  await expect(page.locator(".ProseMirror").first()).toContainText(MINE);
});

for (const width of [390, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    test(`the three choices fit and pass axe (${width}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await serve(page);
      const both = await toDecision(page);
      await setTheme(page, theme);
      await both.scrollIntoViewIfNeeded();
      await axe(page, test.info(), `sukob-obje-verzije-${width}-${theme}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    });
  }
}
