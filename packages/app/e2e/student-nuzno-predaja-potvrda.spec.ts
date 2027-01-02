// WEB-NUZ-PREDAJA-3 (NF-3 PR-4, PR-11, PR-12, PR-18): the declaration's honest empty state, the receipt that
// says what was submitted and opens the process summary, one "Sačuvaj potvrdu" with the PDF only, and the
// accessibility of the steps (axe on steps 2 to 5 and the dialog, aria-modal, the fingerprint read whole).
// The server is the VIZ "puno" scenario over the contract's vectors; every person, text and identifier is invented.
import { axe, setTheme } from "./a11y/check";
import { openAllFolds } from "./fixtures/folds";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const FORM = { formId: "test-izjava", formVersion: 1, formSha256: "a".repeat(64) };
const BASE = {
  submitted: false, currentRevision: 2, version: 4, formText: "Ogledni obrazac.",
  currentForm: { ...FORM, text: "Ogledni obrazac." }, declarationSha256: null, uploads: [],
};
const DRAFT = {
  ...BASE, state: "draft", payload: null,
  draft: {
    baseVersion: 3, revision: 2, form: FORM, ownWork: { confirmed: false }, humanHelp: { received: false, entries: [] },
    ai: { use: "not_used", declaredTools: [], attachments: [], externalAttachmentIds: [] }, confirm: false,
  },
};
// "%PDF-1.7 izmisljeno", as the contract's pattern asks (JVBERi0…).
const PDF = Buffer.from("%PDF-1.7 izmisljeno").toString("base64");

type Answers = {
  declaration?: unknown;
  pdf?: { status: number; body: unknown };
  /** F4-PRE-R02: step 2 reads the conversations from the server; the contract's "none-yet" vector (no conversations). */
  noConversations?: boolean;
};

async function student(page: Page, answers: Answers = {}) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "GET" && path.endsWith("/declaration-v3") && answers.declaration !== undefined) return route.fulfill({ json: answers.declaration });
    if (req.method() === "GET" && path.endsWith("/assistant-conversations") && answers.noConversations) {
      return route.fulfill({ json: { assignmentId: T1, conversations: [] } });
    }
    if (req.method() === "GET" && path.endsWith("/submission/pdf") && answers.pdf !== undefined) {
      return route.fulfill({ status: answers.pdf.status, json: answers.pdf.body });
    }
    const result = server.answer("student", req.method(), path);
    if (result === "hang") return undefined;
    return route.fulfill(result);
  });
}

const main = (page: Page) => page.locator("main");

async function expectSingleStepRow(page: Page) {
  const items = main(page).getByRole("list", { name: "Koraci predaje" }).getByRole("listitem");
  await expect(items).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const rects = await items.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  expect(new Set(rects.map((rect) => Math.round(rect.top))).size).toBe(1);
  for (const rect of rects) expect(rect.height).toBeGreaterThanOrEqual(44);
}

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`PR-4: the declaration says honestly what Ductura recorded and shows no dead element (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await student(page, { declaration: DRAFT, noConversations: true });
      await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/izjava`);
      await setTheme(page, theme);
      await expect(main(page).getByText("U ovom radu nije zabilježen razgovor s Asistentom.", { exact: true })).toBeVisible();
      await expect(main(page).getByText("Ovdje se bilježi ono što napravi sama Ductura, uključujući razgovore s Asistentom. Alate izvan Ducture navedite u „Vašoj izjavi”.", { exact: true })).toBeVisible();
      await expect(main(page).getByText("Nema razgovora za prilaganje.", { exact: true })).toBeVisible();
      await expect(main(page).getByText("Dodaj objašnjenje")).toHaveCount(0);
      await expect(main(page).getByText("Pitanje nastavnika")).toHaveCount(0);
      await expect(main(page)).not.toContainText(/AI pomoćnik|model/iu);
      await axe(page, info, `izjava-prazno-${width}-${theme}`);
      // The step is worked by keyboard: "Uredi izjavu" opens the editing in place.
      const edit = main(page).getByRole("link", { name: /^(Uredi|Ispuni) izjavu$/ });
      await edit.focus();
      await page.keyboard.press("Enter");
      await expect(main(page).getByRole("link", { name: "Zatvori uređivanje" })).toHaveAttribute("aria-expanded", "true");
    });
  }
}

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`PR-11, PR-12, PR-18: the receipt says what was submitted, opens the summary and saves only the PDF (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await student(page);
      await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
      const given = main(page).locator("#sb-given");
      await expect(given).toBeVisible();
      await setTheme(page, theme);
      await expectSingleStepRow(page);
      await expect(given.getByRole("heading", { name: "Što je predano" })).toBeVisible();
      await expect(given.getByRole("listitem")).toHaveCount(4);
      await expect(given.getByRole("listitem").first()).toHaveText(/^Verzija teksta: V\d+$/);
      await expect(given.getByRole("listitem").nth(2)).toHaveText(/^Izjava: /);
      await expect(given.getByRole("listitem").nth(3)).toHaveText(/^Napomene uz rad: /);
      await expect(given).not.toContainText("%");
      const save = main(page).locator("#sb-save");
      await expect(save.getByRole("heading", { name: "Sačuvaj potvrdu" })).toBeVisible();
      await expect(save.getByText("Za Vas, mentora i osobnu pohranu: PDF s QR kodom i otiskom teksta.")).toBeVisible();
      await expect(save.getByText(/^PDF možete čitati bez mreže/)).toBeVisible();
      await expect(main(page).getByText(/^Poslužitelj provjerava potpis potvrde/)).toBeVisible();
      await expect(main(page).getByText(/^Kod se odnosi samo na jednu predaju/)).toBeVisible();
      await expect(save.getByRole("link")).toHaveText(["Preuzmi zapis (PDF s QR kodom)"]);
      // Answer 1: no package for the registrar and no portable record on the receipt.
      await expect(main(page).getByText(/Prenosivi zapis|za referadu/u)).toHaveCount(0);
      await axe(page, info, `potvrda-${width}-${theme}`);
      // PR-18: the summary opens by keyboard, comes into view with the focus on its title, and says so.
      const open = main(page).getByRole("button", { name: "Otvori sažetak procesa" });
      await open.focus();
      await page.keyboard.press("Enter");
      const heading = page.locator("#sb-sum-h");
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport();
      await expect(main(page).getByRole("status").filter({ hasText: "Sažetak procesa je otvoren ispod." })).toBeVisible();
      const close = main(page).getByRole("button", { name: "Zatvori sažetak procesa" });
      await expect(close).toHaveAttribute("aria-expanded", "true");
      await close.press("Space");
      await expect(heading).toHaveCount(0);
      await expect(open).toBeFocused();
      await page.keyboard.press("Space");
      await expect(heading).toBeFocused();
      await expect(close).toHaveAttribute("aria-expanded", "true");
      // WEB-PREDAJA-SAZETO: the summary folds each part into a line; the scan sees every part open.
      await openAllFolds(page);
      await axe(page, info, `potvrda-sazetak-${width}-${theme}`);
    });
  }
}

/** R-203: the submission stays without the receipt of a confirmed record; the server signed the one that says so. */
async function unconfirmed(page: Page) {
  await student(page);
  const requestedAt = "2026-11-12T20:15:00.123456Z";
  const payload = {
    receiptSchema: "ductus-submission-receipt-v4", submissionId: "c4a1e9d2-7b3f-4a65-8e0c-1f2d3b4c5a69",
    evidenceDomainId: "d21fe0a3-103c-42e5-a29e-c102f9030af5", principalId: "72cd1705-85fc-4754-a382-c2500d038368",
    assignmentId: T3, assignmentVersion: 1, documentId: "doc-1", evidencePackageId: "evidence-1", revision: 7,
    artifactSha256: "b".repeat(64), evidenceRecord: "continuity_not_confirmed", requestedAt,
    dueAt: "2026-11-15T22:59:00.000000Z", afterDeadline: false, signedAt: "2026-11-12T20:16:00.654321Z",
  };
  const signature = { algorithm: "Ed25519", keyId: "synthetic-test-key", keyVersion: "1", signatureEncoding: "raw", signatureBase64Url: "A".repeat(86) };
  await page.route(`**/assignments/${T3}/submission`, (route) => route.fulfill({ json: { state: "ceka", revision: 7, requestedAt } }));
  await page.route(`**/assignments/${T3}/submission/unconfirmed-receipt`, (route) => route.fulfill({
    json: { receipt: { payload, payloadDigestSha256: "c".repeat(64), signature } },
  }));
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
}

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`R-203: a submission whose record is not confirmed is submitted and has its receipt (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await unconfirmed(page);
      await setTheme(page, theme);
      await expect(main(page).getByRole("heading", { name: "Predano 12. 11. 2026. u 21:15" })).toBeVisible();
      await expect(main(page).getByText("Neprekinutost zapisa nastanka nije potvrđena.", { exact: false })).toBeVisible();
      await expect(main(page).getByText(/Predaja u obradi|ima praznine/)).toHaveCount(0);
      await expect(main(page).getByRole("link", { name: /^Preuzmi zapis/ })).toHaveCount(0);
      await axe(page, info, `potvrda-nepotvrden-zapis-${width}-${theme}`);
    });
  }
}

test("S-08 K1, K2: the SHA-256 fingerprint is not shown in any form; the note and the copy button stay", async ({ page }) => {
  await student(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
  await expect(main(page).getByText(/[0-9a-f]{64}/)).toHaveCount(0);
  await expect(main(page).getByText(/^([0-9a-f]{4} ){15}[0-9a-f]{4}$/)).toHaveCount(0);
  await expect(main(page).getByText("Niz znakova izračunan iz točnog predanog teksta.", { exact: false })).toBeVisible();
  await expect(main(page).getByRole("button", { name: "Otisak u međuspremnik" })).toBeVisible();
});

test("S-08: the UTC block gives the receipt's times in words, not as ISO text", async ({ page }) => {
  await student(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
  await main(page).getByText("Točna vremena iz potvrde (UTC)").click();
  await expect(main(page).getByText(/\d{1,2}\. [a-zšđčćž]+ 20\d\d\. u \d{2}:\d{2}/).first()).toBeVisible();
  await expect(main(page).getByText(/20\d\d-\d\d-\d\dT/)).toHaveCount(0);
});

test("PR-12: „Preuzmi zapis” saves the receipt's PDF from student.receipt-pdf.get", async ({ page }) => {
  await student(page, { pdf: { status: 200, body: { filename: "potvrda-predaje.pdf", pdfBase64: PDF } } });
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
  const download = page.waitForEvent("download");
  await main(page).getByRole("link", { name: "Preuzmi zapis (PDF s QR kodom)" }).click();
  expect((await download).suggestedFilename()).toBe("potvrda-predaje.pdf");
  await expect(main(page).getByRole("alert").filter({ hasText: "Zapis trenutačno nije moguće preuzeti." })).toHaveCount(0);
});

test("PR-12: a failed download is one alert in the prototype's words", async ({ page }, info) => {
  await student(page, { pdf: { status: 503, body: { error: "unavailable", code: "unavailable", messageKey: "errors.x", status: 503, requestId: "00000000-0000-4000-8000-000000000000" } } });
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
  await main(page).getByRole("link", { name: "Preuzmi zapis (PDF s QR kodom)" }).click();
  await expect(main(page).getByRole("alert").filter({ hasText: "Zapis trenutačno nije moguće preuzeti. Pokušajte ponovno." })).toBeVisible();
  await axe(page, info, "potvrda-preuzimanje-greska");
});

for (const width of [320, 390, 1280]) {
  test(`PR-18: submission steps remain a non-interactive ordered list and pass axe (${width} px)`, async ({ page }, info) => {
    test.setTimeout(60_000); // Six axe scans across three steps and both themes.
    await page.setViewportSize({ width, height: 900 });
    await student(page, { declaration: DRAFT });
    const labels = ["1 Tekst", "2 Izjava", "3 Prije predaje", "4 Predaja", "5 Potvrda"] as const;
    for (const [step, active] of [["izjava", 1], ["pregled", 2], ["slanje", 3]] as const) {
      await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/${step}`);
      const nav = main(page).getByRole("list", { name: "Koraci predaje" });
      await expect(nav).toBeVisible();
      await expect(nav.getByRole("listitem")).toHaveText([...labels]);
      await expect(nav.locator('li[aria-current="step"]')).toHaveText(labels[active]);
      await expect(nav.getByRole("button")).toHaveCount(0);
      await expect(nav.getByRole("link")).toHaveCount(0);
      for (const theme of ["dark", "light"] as const) {
        await setTheme(page, theme);
        if (width >= 390 && (step !== "pregled" || width === 1280)) await expectSingleStepRow(page);
        await expect.poll(() => nav.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        expect((await nav.boundingBox())!.width).toBeLessThanOrEqual(width);
        await axe(page, info, `korak-${step}-${width}-${theme}`);
      }
    }
  });
}

const CONFIRMED = {
  ...BASE, state: "confirmed", version: 5, draft: null, declarationSha256: "d".repeat(64),
  payload: {
    declarationSchema: "ductura-declaration-v1", declarationId: "00000000-0000-4000-8000-0000000000d1", declarationVersion: 5,
    principalId: "00000000-0000-4000-8000-0000000000e1", assignmentId: T1, assignmentVersion: 1,
    documentId: "izmisljeni-dokument-1", revision: 2, form: FORM, ownWork: { confirmed: true },
    humanHelp: { received: false, entries: [] }, ai: { use: "not_used", declaredTools: [], recorded: [], attachments: [] },
    confirmedAt: "2026-11-04T10:00:00.000000Z",
  },
};

for (const theme of ["light", "dark"] as const) {
  test(`PR-18: the dialog „Predati rad?” is aria-modal, takes the focus and passes axe (${theme})`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await student(page, { declaration: CONFIRMED });
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
    await setTheme(page, theme);
    const submit = main(page).getByRole("button", { name: "Predaj rad", exact: true });
    await submit.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Predati rad?" });
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog.locator(":focus")).toHaveCount(1);
    await axe(page, info, `predati-rad-dijalog-${theme}`);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
}
