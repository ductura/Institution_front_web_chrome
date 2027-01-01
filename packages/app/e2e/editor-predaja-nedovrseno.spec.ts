// GR-107: the student says in the submission window what is missing and why. The note is optional, never stops
// the submission, and "Dodano" is said only after the server's answer. The server is the VIZ "puno" scenario; all data is invented.
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const TEXT = "Nedostaje poglavlje o rezultatima jer mjerenje još traje.";
const LABEL = "Što nedostaje i zašto (nije obavezno)";
const UNSENT = "Ono što ste upisali da nedostaje još nije dodano.";
const FORM = { formId: "test-izjava", formVersion: 1, formSha256: "a".repeat(64) };
const CONFIRMED = {
  submitted: false, currentRevision: 2, formText: "Ogledni obrazac.", currentForm: { ...FORM, text: "Ogledni obrazac." }, uploads: [],
  version: 5, state: "confirmed", draft: null, declarationSha256: "d".repeat(64),
  payload: {
    declarationSchema: "ductura-declaration-v1", declarationId: "00000000-0000-4000-8000-0000000000d1", declarationVersion: 5,
    principalId: "00000000-0000-4000-8000-0000000000e1", assignmentId: T1, assignmentVersion: 1,
    documentId: "dokument-izmisljeni-zv-1", revision: 2, form: FORM, ownWork: { confirmed: true },
    humanHelp: { received: false, entries: [] }, ai: { use: "not_used", declaredTools: [], recorded: [], attachments: [] },
    confirmedAt: "2026-11-04T10:00:00.000000Z",
  },
};
const DOCUMENT = Buffer.from(canonicalizeJcs({
  nodes: [{ id: "5f0c1e8a-3b7d-4c2e-9a61-0d4e8b2f7c13", type: "paragraph", children: [{ type: "text", text: "Kućno kompostiranje u gradu širi se među susjedima.", marks: [] }] }],
  schemaVersion: 1,
}));
const OPENED = {
  status: "opened", documentId: "dokument-izmisljeni-zv-1", evidenceProfileId: "standard-v1", currentRevision: 2,
  documentHash: createHash("sha256").update(DOCUMENT).digest("hex"), headSegmentHash: "2".repeat(64), lastSequenceTo: 4,
  document: DOCUMENT.toString("base64"),
  receiptKeys: [{ algorithm: "Ed25519", keyId: "ductus-golden-rfc8032-test-1", keyVersion: "1", encoding: "spki-der",
    keyBase64Url: "MCowBQYDK2VwAyEA11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo", evidenceDomainId: "d21fe0a3-103c-42e5-a29e-c102f9030af5",
    purpose: "receipt", validFrom: "2026-01-01T00:00:00.000Z", validTo: null, revokedAt: null }],
};

async function student(page: Page) {
  const server = generatedServer("puno");
  const notes: unknown[] = [];
  const keys: string[] = [];
  let sends = 0;
  let refuse = true;
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url()).pathname;
    if (url.endsWith("/declaration-v3")) return route.fulfill({ json: CONFIRMED });
    if (req.method() === "POST" && url === "/api/v1/evidence/open") return route.fulfill({ json: { ...OPENED, submitted: sends > 0 } });
    if (req.method() === "POST" && url === "/api/v1/student/submission-notes") {
      keys.push((req.postDataJSON() as { requestKey: string }).requestKey);
      if (refuse) { refuse = false; return route.fulfill({ status: 503, json: { status: "unavailable" } }); }
      notes.push(req.postDataJSON());
      return route.fulfill({ status: 201, json: { id: "00000000-0000-4000-8000-0000000000f1", text: TEXT, createdAt: "2026-11-04T10:05:00.000Z" } });
    }
    const result = server.answer("student", req.method(), url, req.method() === "GET" ? null : req.postData());
    if (result === "hang") return undefined;
    if (req.method() === "POST" && url === "/api/v1/submission/v4") sends += 1;
    return route.fulfill(result);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole("banner", { name: "Zadatak i prikaz" }).getByRole("link", { name: /^Predaj rad/ }).click();
  const dialog = page.getByRole("dialog", { name: "Predaj rad", exact: true });
  await expect(dialog.getByRole("button", { name: "Potvrdi predaju" })).not.toHaveAttribute("aria-disabled", "true");
  return { dialog, notes, keys, sends: () => sends };
}

// SNIMKE=1 writes the pictures of docs/snimke; a plain run only checks.
async function shot(page: Page, name: string) {
  if (!process.env.SNIMKE) return;
  const dir = path.resolve(process.cwd(), "../../docs/snimke/GR-107");
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`) });
}

test("an unfinished work is submitted with a typed note that was never added", async ({ page }) => {
  const { dialog, notes, sends } = await student(page);
  await dialog.getByRole("button", { name: "Navedi što nedostaje i zašto" }).click();
  await dialog.getByLabel(LABEL).fill(TEXT);
  await dialog.getByRole("button", { name: "Potvrdi predaju" }).click();
  const confirm = page.getByRole("dialog", { name: "Predati rad?" });
  await expect(confirm.getByText(UNSENT, { exact: false })).toBeVisible();
  await confirm.getByRole("button", { name: "Predaj rad", exact: true }).click();
  await expect(page).toHaveURL(/\/predaja\/potvrda$/);
  expect(sends()).toBe(1);
  expect(notes).toEqual([]);
});

for (const width of [1440, 820, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`the note is kept after a refusal, then added; it fits and passes axe (${width}, ${theme})`, async ({ page }, info) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: 900 });
      const { dialog, notes, keys, sends } = await student(page);
      await setTheme(page, theme);
      await dialog.getByRole("button", { name: "Navedi što nedostaje i zašto" }).click();
      const field = dialog.getByLabel(LABEL);
      await expect(field).toBeFocused();
      await field.fill(TEXT);
      const add = dialog.getByRole("button", { name: "Dodaj napomenu" });
      await add.scrollIntoViewIfNeeded();
      await axe(page, info, `upis-${width}-${theme}`);
      await shot(page, `upis-${width}-${theme}`);
      await add.click();
      await expect(dialog.getByRole("alert")).toBeVisible();
      await expect(field).toHaveValue(TEXT);
      await expect(dialog.locator("[data-missing-note]").getByText(/^Dodano/)).toHaveCount(0);
      await add.click();
      await expect(field).toHaveCount(0);
      await expect(dialog.locator("[data-missing-note]").getByText(TEXT)).toBeVisible();
      expect(notes).toEqual([{ assignmentId: T1, text: TEXT, requestKey: keys[0] }]);
      expect(keys).toEqual([keys[0], keys[0]]); // the repeated send is the same note for the server
      expect(sends()).toBe(0);
      expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await axe(page, info, `dodano-${width}-${theme}`);
      await shot(page, `dodano-${width}-${theme}`);
    });
  }
}
