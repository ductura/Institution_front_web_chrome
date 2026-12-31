// OS-3: the workbook is downloaded only when the version named in the work can be confirmed; otherwise the student is told,
// nothing is downloaded and the export can be asked again. Keyboard only. Pictures for docs/snimke/OS-3 with SNIMKE=1.
import { mkdirSync, readFileSync } from "node:fs";

import { setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const shots = process.env.SNIMKE === "1" ? "../../docs/snimke/OS-3" : null;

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
  // The first answer opens the table; a later one names another hash, so the version cannot be confirmed.
  let opened = 0;
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({
    json: {
      status: "opened", documentId: DOCUMENT_ID, evidenceProfileId: "standard-v1", currentRevision: 0, documentHash: opened++ ? "0".repeat(64) : ZERO_SHA256,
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

for (const width of [1440, 820, 390] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`an unconfirmed version is not downloaded, ${width} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openSheet(page);
      await setTheme(page, theme);
      let downloads = 0;
      page.on("download", () => { downloads++; });
      const button = page.getByRole("button", { name: "Izvezi .xlsx" });
      await button.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("Nije moguće potvrditi da izvoz odgovara verziji tablice na poslužitelju. Datoteka nije preuzeta.")).toBeVisible();
      // The same button now offers the export again.
      await expect(page.getByRole("button", { name: "Pokušaj ponovno" })).toBeEnabled();
      expect(downloads).toBe(0);
      if (shots) {
        mkdirSync(shots, { recursive: true });
        await page.getByRole("button", { name: "Pokušaj ponovno" }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${shots}/izvoz-${width}-${theme === "dark" ? "tamna" : "svijetla"}.png` });
      }
    });
  }
}
