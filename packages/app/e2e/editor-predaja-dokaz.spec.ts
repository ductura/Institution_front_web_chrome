// M5-20, M5-23, M5-24: the submission window of the editor. An unconfirmed declaration stops it and the
// count beside "Predaj rad" follows the confirmation; "Predano" is said only after the server's answer;
// no connection sends nothing; 409 not_open after the deadline is a panel of its own; the submitted work
// opens its receipt after a reload. The server is the VIZ "puno" scenario; all data is invented.
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const WORK = `/aplikacija/student/radni-prostor/${T1}`;
const BLOCKER = "Izjava je ispunjena, ali još nije potvrđena.";
const FORM = { formId: "test-izjava", formVersion: 1, formSha256: "a".repeat(64) };
const BASE = { submitted: false, currentRevision: 2, formText: "Ogledni obrazac.", currentForm: { ...FORM, text: "Ogledni obrazac." }, uploads: [] };
const DRAFT = {
  ...BASE, version: 4, state: "draft", payload: null, declarationSha256: null,
  draft: { baseVersion: 4, revision: 2, form: FORM, ownWork: { confirmed: false }, humanHelp: { received: false, entries: [] },
    ai: { use: "not_used", declaredTools: [], attachments: [], externalAttachmentIds: [] }, confirm: false },
};
const CONFIRMED = {
  ...BASE, version: 5, state: "confirmed", draft: null, declarationSha256: "d".repeat(64),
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
  document: DOCUMENT.toString("base64"), submitted: false,
  receiptKeys: [{ algorithm: "Ed25519", keyId: "ductus-golden-rfc8032-test-1", keyVersion: "1", encoding: "spki-der",
    keyBase64Url: "MCowBQYDK2VwAyEA11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo", evidenceDomainId: "d21fe0a3-103c-42e5-a29e-c102f9030af5",
    purpose: "receipt", validFrom: "2026-01-01T00:00:00.000Z", validTo: null, revokedAt: null }],
};

type Options = { confirmed?: boolean; notOpen?: boolean };

async function student(page: Page, { confirmed = false, notOpen = false }: Options = {}) {
  const server = generatedServer("puno");
  const sent: string[] = [];
  let declared = confirmed;
  let submitted = false;
  let release = () => {};
  let held: Promise<void> | null = null;
  await page.clock.setFixedTime(new Date(notOpen ? "2026-11-10T12:00:00+01:00" : FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url()).pathname;
    if (req.method() !== "GET") sent.push(`${req.method()} ${url}`);
    if (url.endsWith("/declaration-v3")) {
      if (req.method() === "PUT") declared = true;
      return route.fulfill({ json: declared ? CONFIRMED : DRAFT });
    }
    // The late rule and the exceptions cannot be read, so only the server's answer closes the submission.
    if (notOpen && /\/late-(submission(-exceptions)?|rule)$/.test(url)) return route.fulfill({ status: 503, json: { status: "unavailable" } });
    if (req.method() === "POST" && url === "/api/v1/evidence/open") return route.fulfill({ json: { ...OPENED, submitted } });
    if (submitted && url.endsWith("/student/assignment-work")) return route.fulfill({ json: { assignments: [{ assignmentId: T1, workState: "submitted" }] } });
    if (req.method() === "POST" && url === "/api/v1/submission/v4") {
      await held;
      if (notOpen) return route.fulfill({ status: 409, json: { status: "not_open" } });
    }
    const result = server.answer("student", req.method(), url, req.method() === "GET" ? null : req.postData());
    if (result === "hang") return undefined;
    if (req.method() === "POST" && url === "/api/v1/submission/v4" && result.status === 200) submitted = true;
    return route.fulfill(result);
  });
  return {
    sends: () => sent.filter((s) => s === "POST /api/v1/submission/v4").length,
    hold: () => { held = new Promise((resolve) => { release = () => { held = null; resolve(); }; }); },
    release: () => release(),
  };
}

async function openDialog(page: Page) {
  await page.goto(WORK);
  await skipGuide(page);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const link = page.getByRole("banner", { name: "Zadatak i prikaz" }).getByRole("link", { name: /^Predaj rad/ });
  await link.click();
  const dialog = page.getByRole("dialog", { name: "Predaj rad", exact: true });
  await expect(dialog.getByRole("button", { name: "Potvrdi predaju" })).toBeVisible();
  return { link, dialog };
}

async function toConfirm(page: Page) {
  const next = page.getByRole("dialog", { name: "Predaj rad", exact: true }).getByRole("button", { name: "Potvrdi predaju" });
  await expect(next).not.toHaveAttribute("aria-disabled", "true");
  await next.click();
  return page.getByRole("dialog", { name: "Predati rad?" });
}

// SNIMKE=1 writes the pictures of docs/snimke; a plain run only checks.
async function shot(page: Page, task: string, name: string) {
  if (!process.env.SNIMKE) return;
  const dir = path.resolve(process.cwd(), "../../docs/snimke", task);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`) });
}

test("the unconfirmed declaration stops the window; confirmed, one send, and Predano only after the server", async ({ page }) => {
  const server = await student(page);
  const { link, dialog } = await openDialog(page);
  await expect(dialog.getByText(BLOCKER, { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Potvrdi predaju" })).toHaveAttribute("aria-disabled", "true");
  const before = await link.getAttribute("aria-label") ?? await link.innerText();
  await dialog.getByRole("checkbox", { name: "Potvrđujem izjavu" }).click();
  await expect(dialog.getByText(BLOCKER, { exact: true })).toHaveCount(0);
  await expect.poll(async () => await link.getAttribute("aria-label") ?? await link.innerText()).not.toBe(before);

  const confirm = await toConfirm(page);
  server.hold();
  await confirm.getByRole("button", { name: "Predaj rad", exact: true }).click();
  await expect(confirm.getByRole("button", { name: /Predaj|Šaljem|Predajem/ }).last()).toHaveAttribute("aria-busy", "true");
  await expect(page.getByText(/^Predano/)).toHaveCount(0);
  server.release();
  await expect(page).toHaveURL(new RegExp("/predaja/potvrda$"));
  await expect(page.locator("main").getByText(/^Predano /).first()).toBeVisible();
  expect(server.sends()).toBe(1);
  await page.reload();
  await expect(page.locator("main").getByText(/^Predano /).first()).toBeVisible();
  expect(server.sends()).toBe(1);
});

test("without a connection the window sends nothing; back online and after a reload it opens again", async ({ page, context }) => {
  const server = await student(page, { confirmed: true });
  const { dialog } = await openDialog(page);
  const confirm = await toConfirm(page);
  await context.setOffline(true);
  const submit = confirm.getByRole("button", { name: "Predaj rad", exact: true });
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await submit.click({ force: true });
  await expect(page.getByText(/^Predano/)).toHaveCount(0);
  expect(server.sends()).toBe(0);
  await context.setOffline(false);
  await expect(submit).not.toHaveAttribute("aria-disabled", "true");
  await page.reload();
  await openDialog(page);
  await expect(dialog.getByRole("button", { name: "Potvrdi predaju" })).not.toHaveAttribute("aria-disabled", "true");
  expect(server.sends()).toBe(0);
});

for (const width of [1440, 820, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`the stop and the refusal after the deadline fit and pass axe (${width}, ${theme})`, async ({ page }, info) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: 900 });
      const server = await student(page, { notOpen: true });
      const { dialog } = await openDialog(page);
      await setTheme(page, theme);
      await expect(dialog.getByText(BLOCKER, { exact: true })).toBeVisible();
      await axe(page, info, `zapreka-${width}-${theme}`);
      await shot(page, "M5-20", `zapreka-${width}-${theme}`);
      await dialog.getByRole("checkbox", { name: "Potvrđujem izjavu" }).click();
      const confirm = await toConfirm(page);
      await confirm.getByRole("checkbox").check();
      const submit = confirm.getByRole("button", { name: "Predaj rad", exact: true });
      await submit.focus();
      await expect(submit).toBeFocused();
      await page.keyboard.press("Enter");
      const refused = page.getByRole("dialog", { name: "Predati rad?" });
      await expect(refused.getByText("Predaja za ovaj zadatak više nije otvorena. Rok je bio 8. 11. 2026. u 23:59.", { exact: false })).toBeVisible();
      await expect(refused.getByRole("button", { name: "Predaj rad", exact: true })).toHaveCount(0);
      await expect(page.getByText(/^Predano/)).toHaveCount(0);
      expect(server.sends()).toBe(1);
      expect(await refused.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await axe(page, info, `odbijeno-${width}-${theme}`);
      await shot(page, "M5-24", `odbijeno-${width}-${theme}`);
    });
  }
}

test("ED-POB-07: the submission window opens from the keyboard, holds the focus and gives it back", async ({ page }) => {
  await student(page);
  await page.goto(WORK);
  await skipGuide(page);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const link = page.getByRole("banner", { name: "Zadatak i prikaz" }).getByRole("link", { name: /^Predaj rad/ });
  await link.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Predaj rad", exact: true });
  await expect(dialog.getByText(BLOCKER, { exact: true })).toBeVisible();
  const inside = () => dialog.evaluate((node) => node.contains(document.activeElement));
  await expect.poll(inside).toBe(true);
  for (let stop = 0; stop < 12; stop += 1) {
    await page.keyboard.press("Tab");
    expect(await inside(), `tab stop ${stop + 1}`).toBe(true);
    await expect(page.locator(":focus")).toHaveAccessibleName(/\S/);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(link).toBeFocused();
});
