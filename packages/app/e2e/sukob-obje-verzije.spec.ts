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
const NEWER = "Još novija rečenica s drugog uređaja";
const HEAD = "b".repeat(64);

const version = (first: string) => {
  const doc = structuredClone(FIXTURE_V4) as { nodes: Record<string, unknown>[] };
  doc.nodes = [{ type: "paragraph", id: "10000000-0000-4000-8000-000000000001", children: [{ type: "text", text: first, marks: [] }] }];
  return Buffer.from(canonicalizeJcs(doc)).toString("base64");
};

const hashOf = (document: string) => createHash("sha256").update(Buffer.from(document, "base64")).digest("hex");

/** What the open that follows the take answers: nothing at all, an ended sign-in, or a version newer than the one taken. */
type NextOpen = "hang" | "signed-out" | "moved";
type Server = { newer: boolean; revision: number; pointAnswer: number; advanceAfterPoint?: boolean; holder: boolean; takeThen: NextOpen | null; waiting: number; calls: { path: string; body: Record<string, unknown> }[] };

async function serve(page: Page): Promise<Server> {
  const state: Server = { newer: false, revision: 1, pointAnswer: 200, holder: true, takeThen: null, waiting: 0, calls: [] };
  const fake = generatedServer("puno");
  let base = 0;
  let sequence = 0;
  let opens = 0;
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/commit")) {
      const body = request.postDataJSON() as Record<string, unknown>;
      state.calls.push({ path: "commit", body });
      if (body.baseRevision !== base || state.newer) return; // The new version's receipt is not part of this test.
      state.newer = true;
      return route.fulfill({ status: 409, json: {
        status: "stale_base", currentRevision: base + 1, documentHash: hashOf(version(OTHER)), headSegmentHash: HEAD, lastSequenceTo: sequence + 1,
      } });
    }
    if (path.endsWith("/checkpoints") && request.method() === "POST") {
      state.calls.push({ path: "point", body: request.postDataJSON() as Record<string, unknown> });
      if (state.pointAnswer !== 200) return route.fulfill({ status: state.pointAnswer, json: { status: "unavailable" } });
      const revision = base + state.revision;
      if (state.advanceAfterPoint) {
        state.advanceAfterPoint = false;
        state.revision += 1;
      }
      return route.fulfill({ json: state.holder ? { outcome: "saved", revision } : { outcome: "no_saved_revision" } });
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    // The first open after the choice belongs to the take, the second to the load that follows it.
    if (state.takeThen !== null && (opens += 1) > 1) {
      const then = state.takeThen;
      state.waiting += 1;
      if (then === "hang") return;
      state.takeThen = null;
      if (then === "signed-out") return route.fulfill({ status: 401, json: { status: "unauthenticated" } });
      state.revision += 1;
    }
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    base = result.currentRevision;
    sequence = result.lastSequenceTo;
    const document = version(state.revision > 1 ? NEWER : state.newer ? OTHER : "Zajednički početak");
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, document,
      documentHash: hashOf(document),
      ...(state.newer ? { currentRevision: base + state.revision, headSegmentHash: HEAD, lastSequenceTo: result.lastSequenceTo + state.revision } : {}),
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

test("mine asks again if the server changed between the comparison and the click", async ({ page }) => {
  const server = await serve(page);
  await toDecision(page);
  const dialog = dialogOf(page);
  const mine = dialog.getByRole("button", { name: "Zadrži tekst s ovog uređaja" });
  await expect(dialog).toContainText("drugog");
  await expect(dialog).not.toContainText("novija");
  const before = server.calls.length;
  server.revision += 1;
  await mine.click();
  await expect(dialog.getByRole("alert")).toContainText("Odluka nije primijenjena");
  await expect(dialog).toContainText("novija", { timeout: 20_000 });
  await expect(page.locator(".ProseMirror").first()).toContainText(MINE);
  expect(server.calls.slice(before)).toEqual([]);
  await mine.click();
  await expect.poll(() => server.calls.slice(before).map(({ path }) => path), { timeout: 20_000 }).toEqual(["commit"]);
  const commit = server.calls[before]!.body;
  expect(commit.baseRevision).toBe((server.calls[0]!.body.baseRevision as number) + 2);
  expect(Buffer.from(String(commit.document), "base64").toString("utf8")).toContain(MINE);
});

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

test("both asks again if a newer revision arrives between the checkpoint and adoption", async ({ page }) => {
  const server = await serve(page);
  const both = await toDecision(page);
  const dialog = dialogOf(page);
  await expect(dialog).toContainText("drugog");
  await expect(dialog).not.toContainText("novija");
  const before = server.calls.length;
  server.advanceAfterPoint = true;
  await both.click();
  await expect(dialog.getByRole("alert")).toContainText("Odluka nije primijenjena");
  await expect(page.locator(".ProseMirror").first()).toContainText(MINE);
  await expect(dialog).toContainText("novija", { timeout: 20_000 });
  const calls = () => server.calls.slice(before).map(({ path }) => path);
  expect(calls()).toEqual(["point"]);
  await both.click();
  await expect.poll(calls, { timeout: 20_000 }).toEqual(["point", "point", "commit"]);
  const commit = server.calls.at(-1)!.body;
  expect(commit.baseRevision).toBe((server.calls[0]!.body.baseRevision as number) + 2);
  expect(Buffer.from(String(commit.document), "base64").toString("utf8")).toContain(MINE);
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

for (const [choice, path] of [["Zadrži obje verzije", ["point", "commit"]], ["Zadrži tekst s ovog uređaja", ["commit"]]] as const) {
  test(`„${choice}”: the text returns to the work after a refresh right after the choice`, async ({ page }) => {
    const server = await serve(page);
    await toDecision(page);
    const before = server.calls.length;
    server.takeThen = "hang";
    await dialogOf(page).getByRole("button", { name: choice }).click();
    await expect.poll(() => server.waiting, { timeout: 20_000 }).toBeGreaterThan(0);
    server.takeThen = null;
    await page.reload();
    await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
    await expect(editorOf(page)).not.toContainText(OTHER);
    await expect.poll(() => server.calls.slice(before).map((call) => call.path), { timeout: 20_000 }).toEqual(path);
  });

  test(`„${choice}”: the text returns to the work when the sign-in ended right after the choice`, async ({ page }) => {
    const server = await serve(page);
    await toDecision(page);
    const before = server.calls.length;
    server.takeThen = "signed-out";
    await dialogOf(page).getByRole("button", { name: choice }).click();
    await expect.poll(() => server.waiting, { timeout: 20_000 }).toBe(1);
    await expect(editorOf(page)).toHaveCount(0);
    await page.reload();
    await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
    await expect.poll(() => server.calls.slice(before).at(-1)?.path, { timeout: 20_000 }).toBe("commit");
  });

  test(`„${choice}”: a version that came after the choice is not replaced, the student decides again`, async ({ page }) => {
    const server = await serve(page);
    await toDecision(page);
    const before = server.calls.length;
    server.takeThen = "moved";
    await dialogOf(page).getByRole("button", { name: choice }).click();
    await expect.poll(() => server.waiting, { timeout: 20_000 }).toBe(1);
    await expect(dialogOf(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Odluči o razlici" }).click({ timeout: 20_000 });
    await expect(dialogOf(page)).toContainText("novija");
    await expect(page.locator(".ProseMirror").first()).toContainText(MINE);
    expect(server.calls.slice(before).filter((call) => call.path === "commit")).toEqual([]);
    await dialogOf(page).getByRole("button", { name: choice }).click();
    const sent = () => server.calls.slice(before).filter((call) => call.path === "commit").map((call) => call.body.baseRevision);
    await expect.poll(sent, { timeout: 20_000 }).toEqual([(server.calls[0]!.body.baseRevision as number) + 2]);
  });
}

test("a member of a team who is not its holder is told why both versions cannot stay, and the other choices do", async ({ page }) => {
  const server = await serve(page);
  const both = await toDecision(page);
  server.holder = false;
  const before = server.calls.length;
  await both.click();
  await expect(dialogOf(page).getByRole("alert")).toContainText("samo član tima na čije se ime rad vodi");
  await expect(both).toHaveCount(0);
  await expect(dialogOf(page)).not.toContainText("ne odgovara");
  expect(server.calls.slice(before).map(({ path }) => path)).toEqual(["point"]);
  await axe(page, test.info(), "sukob-obje-verzije-nije-nositelj");
  await dialogOf(page).getByRole("button", { name: "Zadrži tekst s ovog uređaja" }).click();
  await expect.poll(() => server.calls.at(-1)?.path, { timeout: 20_000 }).toBe("commit");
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
