// WEB-V14-SHEET-GRID / F4-V14-R03: keyboard use and accessibility of the spreadsheet grid at 1250 and 400 px, on the real
// work page. The page opens the grid for a task whose kind is a table (`workKind: "spreadsheet"` beside
// `documentKind: "text"`, SRV-V14-KIND-ENUM v2); the opening is revision 0 of a table. The receipt keys are the
// contract's own invented test keys; people, courses and ids are invented.
import { readFileSync } from "node:fs";

import { verifyCanonicalEvidencePayloadV2 } from "../../editor-core/src/document/forensics/evidence-chain-v2";
import { replayEvidenceSegmentsV2 } from "../../editor-core/src/document/forensics/evidence-replay-v2";
import { createSheetReplayer } from "../../editor-core/src/serverSync/sheet-sync";
import {
  canonicalSheetDocument, SHEET_STEP_FORMAT_V1, sheetCellSha256, sheetRevisionZeroDocument,
  type Sheet, type SheetDocument, type SheetStep,
} from "../../editor-core/src/sheet/index";
import type { EvidenceSegmentTransaction, PendingTransaction } from "../../editor-core/src/sync/journal-types";
import { axe, hiddenFocus, setTheme, type Theme } from "./a11y/check";

import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5a";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d5a";
const SCOPE = "d".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const DOCUMENT_ID = "dokument-izmisljena-tablica-1";
// packages/editor-core/src/sheet/steps.ts: sheetRevisionZeroDocument() as JCS and SHEET_REVISION_ZERO_SHA256.
const ZERO_JCS = '{"kind":"spreadsheet","schemaVersion":1,"sheets":[{"cells":{},"columns":10,"id":"00000000-0000-4000-8000-000000000000","name":"List1","rows":100}]}';
const ZERO_SHA256 = "70f7ffa27faf9f771316120c2b2f94e351aed32af3b94177d4c85ff56b0066e4";

type Vector = { route: string; name: string; response?: { body?: { receiptKeys?: unknown } } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const receiptKeys = vectors.find((v) => v.route === "evidence.open.post" && v.name === "opened")?.response?.body?.receiptKeys;

async function openSheet(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledna tablica troškova", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false, documentKind: "text", workKind: "spreadsheet" },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({
    json: {
      status: "opened", documentId: DOCUMENT_ID, evidenceProfileId: "standard-v1", currentRevision: 0, documentHash: ZERO_SHA256,
      headSegmentHash: null, lastSequenceTo: 0, document: Buffer.from(ZERO_JCS, "utf8").toString("base64"), receiptKeys,
      submitted: false, lastSignedAt: null, documentKind: "text", workKind: "spreadsheet",
    },
  }));
  // Nothing is confirmed in these tests; a commit, if one left, waits unanswered on this device.
  await page.route("**/api/v1/evidence/commit", () => { /* never answered */ });
  await page.goto(PATH);
  const grid = page.getByRole("grid", { name: /Tablica/ });
  await expect(grid).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return grid;
}

const cell = (page: Page, ref: string) => page.locator(`[data-cell="${ref}"]`);

async function fill(page: Page, ref: string, text: string, finish = "Enter") {
  await cell(page, ref).focus();
  await page.keyboard.press("F2");
  await page.keyboard.press("Control+a");
  await page.keyboard.type(text);
  await page.keyboard.press(finish);
}

async function openSheetForAccessibility(page: Page, theme: Theme) {
  await openSheet(page);
  await fill(page, "A1", "5");
  await fill(page, "B1", "=A1*2");
  await setTheme(page, theme);
}

async function editDuringFirstSave(page: Page, edit: () => Promise<void>) {
  await openSheet(page);
  let paused!: () => void;
  const entered = new Promise<void>((resolve) => { paused = resolve; });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.exposeFunction("holdFirstSheetSave", () => { paused(); return gate; });
  // Suspend the recorder's initial document hash. Use real Web Crypto for every digest, including this one.
  await page.evaluate((zero) => {
    const digest = crypto.subtle.digest;
    crypto.subtle.digest = async function (algorithm, data) {
      if (new TextDecoder().decode(data) === zero) {
        crypto.subtle.digest = digest;
        await (window as typeof window & { holdFirstSheetSave: () => Promise<void> }).holdFirstSheetSave();
      }
      return digest.call(this, algorithm, data);
    };
  }, ZERO_JCS);

  try {
    await fill(page, "A1", "10");
    await entered;
    await edit();
    // Queue a flush behind every action before releasing the first one. The request starts only after the journal writes.
    await Promise.all([
      page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/evidence/commit"),
      page.evaluate(() => { window.dispatchEvent(new Event("pagehide")); }).then(release),
    ]);
  } finally {
    release();
  }
}

async function expectSavedSheet(page: Page, cells: Sheet["cells"], steps: SheetStep[], displayed: Record<string, string>) {
  const saved = await page.evaluate(async ({ scope, id }) => {
    const read = <T,>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await read(indexedDB.open(`ductus-journal-v1-${scope}`));
    try {
      const tx = db.transaction(["snapshots", "pending"], "readonly");
      const [snapshot, rows] = await Promise.all([
        read(tx.objectStore("snapshots").get(id)) as Promise<{ document: SheetDocument }>,
        read(tx.objectStore("pending").index("documentId").getAll(id)) as Promise<PendingTransaction<EvidenceSegmentTransaction>[]>,
      ]);
      return {
        document: snapshot.document,
        rows: rows.sort((a, b) => a.localSeq - b.localSeq).map(({ tx }) => ({
          bytes: Array.from(tx.segment), hash: tx.segmentHash, document: new TextDecoder().decode(tx.document),
        })),
      };
    } finally {
      db.close();
    }
  }, { scope: SCOPE, id: DOCUMENT_ID });

  expect(saved.rows.length).toBeGreaterThan(0);
  const segments = await Promise.all(saved.rows.map(async (row, i) => {
    const verified = await verifyCanonicalEvidencePayloadV2(Uint8Array.from(row.bytes), SHEET_STEP_FORMAT_V1);
    if (!verified.ok) throw new Error(`Invalid journal segment ${i}: ${verified.reason}`);
    expect(verified.sha256).toBe(row.hash);
    expect(verified.segment.predecessorSegmentHash).toBe(saved.rows[i - 1]?.hash ?? null);
    return verified.segment;
  }));
  expect(segments.flatMap((segment) => segment.events.flatMap((event) => event.steps))).toEqual(steps);
  const expected = sheetRevisionZeroDocument();
  expected.sheets[0]!.cells = cells;
  const canonical = canonicalSheetDocument(expected);
  expect(saved.document).toEqual(expected);
  expect(saved.rows.at(-1)!.document).toBe(canonical);
  const replay = await replayEvidenceSegmentsV2(JSON.parse(ZERO_JCS), segments, createSheetReplayer());
  expect(replay).toEqual({ ok: true, canonicalDocument: canonical, documentSha256: segments.at(-1)!.finalDocumentHash });

  for (const [ref, value] of Object.entries(displayed)) await expect(cell(page, ref)).toHaveText(value);
  await page.reload();
  await expect(page.getByRole("grid", { name: /Tablica/ })).toBeVisible();
  for (const [ref, value] of Object.entries(displayed)) await expect(cell(page, ref)).toHaveText(value);
}

const sheetId = sheetRevisionZeroDocument().sheets[0]!.id;
const setCell = (ref: string, value: number, replacedSha256?: string): SheetStep => ({
  type: "cellSet", sheetId, ref, value, ...(replacedSha256 === undefined ? {} : { replacedSha256 }),
});

test("preserves consecutive cell edits while local recording is blocked", async ({ page }) => {
  const formula = "=SUM(A1:A2)";
  await editDuringFirstSave(page, async () => {
    await fill(page, "A2", "5");
    await fill(page, "A3", formula);
  });
  await expectSavedSheet(page, { A1: { value: 10 }, A2: { value: 5 }, A3: { value: null, formula } }, [
    setCell("A1", 10), setCell("A2", 5), { type: "cellSet", sheetId, ref: "A3", formula },
  ], { A1: "10", A2: "5", A3: "15" });
});

test("records replacements, undo and redo in input order while local recording is blocked", async ({ page }) => {
  await editDuringFirstSave(page, async () => {
    await fill(page, "A2", "5");
    await fill(page, "A1", "12");
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+y");
    await page.keyboard.press("Control+Shift+z");
  });
  const h10 = await sheetCellSha256({ value: 10 });
  const h12 = await sheetCellSha256({ value: 12 });
  const h5 = await sheetCellSha256({ value: 5 });
  await expectSavedSheet(page, { A1: { value: 12 }, A2: { value: 5 } }, [
    setCell("A1", 10), setCell("A2", 5), setCell("A1", 12, h10), setCell("A1", 10, h12),
    { type: "cellClear", sheetId, ref: "A2", removedSha256: h5 }, setCell("A2", 5), setCell("A1", 12, h10),
  ], { A1: "12", A2: "5" });
});

for (const width of [1250, 400]) {
  test.describe(`SheetGrid at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("keys: arrows, F2, Enter, Tab, Esc and Ctrl+Z", async ({ page }) => {
      await openSheet(page);
      await fill(page, "A1", "10");
      await fill(page, "A2", "32");
      await fill(page, "A3", "=SUM(A1:A2)");
      await expect(cell(page, "A3")).toHaveText("42");

      await cell(page, "A1").focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowRight");
      await expect(cell(page, "B2")).toBeFocused();

      await page.keyboard.press("F2");
      await page.keyboard.type("odustani");
      await page.keyboard.press("Escape");
      await expect(cell(page, "B2")).toHaveText("");
      await expect(cell(page, "B2")).toBeFocused();

      await fill(page, "B2", "tab", "Tab");
      await expect(cell(page, "C2")).toBeFocused();

      await page.keyboard.press("Control+z");
      await expect(cell(page, "B2")).toHaveText("");
    });

    test("range selection and an error value read out in words", async ({ page }) => {
      await openSheet(page);
      await fill(page, "A1", "0");
      await fill(page, "B1", "=1/A1");
      await expect(cell(page, "B1")).toHaveText("#DIV/0!");
      await expect(cell(page, "B1")).toHaveAttribute("aria-label", /dijeljenje nulom/);
      await cell(page, "A1").focus();
      await page.keyboard.press("Shift+ArrowRight");
      await page.keyboard.press("Shift+ArrowDown");
      await expect(page.locator('[role="gridcell"][aria-selected="true"]')).toHaveCount(4);
    });

    for (const theme of ["dark", "light"] as const) {
      test.describe(theme, () => {
        // Keep these fresh page contexts on the same worker to avoid two copies of the same grid competing.
        test.describe.configure({ mode: "default" });
        test("axe", async ({ page }, info) => {
          await openSheetForAccessibility(page, theme);
          await test.step("scan the full page with axe", () => axe(page, info, `sheet-grid-${width}-${theme}`, { singleDocument: true }));
        });

        test("visible focus", async ({ page }) => {
          await openSheetForAccessibility(page, theme);
          expect(await hiddenFocus(page, 20)).toEqual([]);
        });
      });
    }
  });
}
