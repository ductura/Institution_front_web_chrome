// WEB-NUZ-PREDAJA-2 (NF-3 PR-3, PR-7, PR-8, PR-9; Daniel's answer 3): step 3 lists what to look at, the
// dialog "Predati rad?" says only what is true and asks a late submission twice, a refused, not open or
// unknown outcome is a panel of its own, and an unknown one is read again. The server is the VIZ "puno"
// scenario over the contract's vectors, with the declaration, the text, the deadline and the answer of
// the submission set per test. Every person, course, text and identifier is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import { createHash } from "node:crypto";

import { skipGuide } from "./fixtures/guide";
import { axe, setTheme } from "./a11y/check";
import { openAllFolds, openWorkFolds } from "./fixtures/folds";
import { expect, test, type Page } from "./fixtures/test";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const FORM = { formId: "test-izjava", formVersion: 1, formSha256: "a".repeat(64) };
const CONFIRMED = {
  submitted: false, currentRevision: 2, version: 5, formText: "Ogledni obrazac.",
  currentForm: { ...FORM, text: "Ogledni obrazac." }, uploads: [],
  state: "confirmed", draft: null, declarationSha256: "d".repeat(64),
  payload: {
    declarationSchema: "ductura-declaration-v1", declarationId: "00000000-0000-4000-8000-0000000000d1", declarationVersion: 5,
    principalId: "00000000-0000-4000-8000-0000000000e1", assignmentId: T1, assignmentVersion: 1,
    documentId: "dokument-izmisljeni-zv-1", revision: 2, form: FORM, ownWork: { confirmed: true },
    humanHelp: { received: false, entries: [] }, ai: { use: "not_used", declaredTools: [], recorded: [], attachments: [] },
    confirmedAt: "2026-11-04T10:00:00.000000Z",
  },
};

/** The invented text on the server, in the canonical bytes the server keeps (the editor opens no others): one place before any heading, one under a heading. */
const DOCUMENT = Buffer.from(canonicalizeJcs({
  nodes: [
    { id: "5f0c1e8a-3b7d-4c2e-9a61-0d4e8b2f7c13", type: "paragraph", children: [{ type: "text", text: "Kućno kompostiranje u gradu [izvor] širi se među susjedima.", marks: [] }] },
    { id: "8b3e2d71-6c4f-4a90-b5d2-e17f0a9c3b46", type: "heading", level: 1, children: [{ type: "text", text: "2. Ogledna analiza", marks: [] }] },
    { id: "9c4f3e82-7d5a-4b01-86e3-f28a1b0d4c57", type: "paragraph", children: [{ type: "text", text: "Broj oglednih kućanstava [?] raste.", marks: [] }] },
  ],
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
const EXCEPTION_UNTIL = "2026-11-12T22:59:00.000Z";

type Answers = {
  /** The answer of submission.submit-fourth.post: a status and a body. */
  submit?: { status: number; body: unknown };
  /** student.submission.get: a status to answer with (503 keeps the outcome unknown). */
  state?: number;
  /** The teacher's exception for this student until EXCEPTION_UNTIL. */
  exception?: boolean;
  /** The moment of the page: after T1's deadline for a late submission. */
  now?: string;
  /**
   * F4-PRE-R01: the assignment's late rule and this student's late-submission exceptions. Left out, both reads
   * answer 503, so the timing stays as the deadline alone says and the server's 409 decides (the fallback).
   */
  late?: { allowed: boolean; consequence?: string; exceptionsUntil: readonly string[] };
  /** The assignment's word range (student.assignment-requirements.get); the scenario's own when left out. */
  range?: { min: number | null; max: number | null };
};

/** The "puno" student on T1, with a confirmed declaration and the text above. */
async function student(page: Page, answers: Answers = {}) {
  const server = generatedServer("puno");
  const reads = { state: 0 };
  await page.clock.setFixedTime(new Date(answers.now ?? FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "GET" && path.endsWith("/declaration-v3")) return route.fulfill({ json: CONFIRMED });
    if (req.method() === "POST" && path === "/api/v1/evidence/open") return route.fulfill({ json: OPENED });
    // WEB-V17-FORMAT-CHECK: invented format rules for the form check of step 3.
    if (req.method() === "GET" && path.endsWith("/format-rules/v3")) return route.fulfill({ json: { wordMin: 100, wordMax: null, minSources: 0, requiredSections: [], citationStyle: "fpzg", font: null, size: null, spacing: null } });
    if (req.method() === "GET" && path.endsWith("/requirements") && answers.range) return route.fulfill({ json: { wordRange: answers.range } });
    if (req.method() === "GET" && path.endsWith("/late-submission")) {
      return answers.late === undefined ? route.fulfill({ status: 503, json: { status: "unavailable" } }) : route.fulfill({ json: { lateSubmissionAllowed: answers.late.allowed } });
    }
    // 5-M21: the rule with its consequence.
    if (req.method() === "GET" && path.endsWith("/late-rule")) {
      return answers.late === undefined ? route.fulfill({ status: 503, json: { status: "unavailable" } })
        : route.fulfill({ json: { lateSubmissionAllowed: answers.late.allowed, consequence: answers.late.consequence ?? null, setAt: "2026-10-01T08:00:00.000Z" } });
    }
    if (req.method() === "GET" && path.endsWith("/late-submission-exceptions")) {
      return answers.late === undefined ? route.fulfill({ status: 503, json: { status: "unavailable" } }) : route.fulfill({ json: { exceptions: answers.late.exceptionsUntil.map((untilAt, i) => (
        { id: `00000000-0000-4000-8000-0000000000a${i}`, kind: "exception", untilAt, reasonId: "justified", createdAt: "2026-11-09T09:00:00.000Z" })) } });
    }
    if (req.method() === "POST" && path === "/api/v1/submission/v4" && answers.submit !== undefined) {
      return route.fulfill({ status: answers.submit.status, json: answers.submit.body });
    }
    if (req.method() === "GET" && path.endsWith("/submission") && answers.state !== undefined) {
      reads.state += 1;
      return route.fulfill({ status: answers.state, json: { status: "unavailable" } });
    }
    if (req.method() === "GET" && path.endsWith("/deadline-extensions") && answers.exception) {
      return route.fulfill({ json: { extensions: [{ id: "00000000-0000-4000-8000-0000000000f1", scope: "one", previousDueAt: "2026-11-08T22:59:00.000Z", dueAt: EXCEPTION_UNTIL, reasonId: "justified", createdAt: "2026-11-09T09:00:00.000Z" }] } });
    }
    const result = server.answer("student", req.method(), path);
    if (result === "hang") return undefined;
    if (answers.exception && req.method() === "GET" && path === "/api/v1/student/assignments" && "body" in result && typeof result.body === "string") {
      const body = JSON.parse(result.body) as { courses: { assignments: { id: string; extendedDueAt?: string }[] }[] };
      for (const course of body.courses) for (const a of course.assignments) if (a.id === T1) a.extendedDueAt = EXCEPTION_UNTIL;
      return route.fulfill({ ...result, body: JSON.stringify(body) });
    }
    return route.fulfill(result);
  });
  return reads;
}

const submitButton = (page: Page) => page.locator("main").getByRole("button", { name: "Predaj rad", exact: true });

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`PR-3: step 3 lists the places and the pastes, says the form check honestly, and "Dalje" leads on (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await student(page);
      await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/pregled`);
      await setTheme(page, theme);
      // WEB-PREDAJA-SAZETO: the places are one card; its list opens under it.
      await openWorkFolds(page, ["Mjesta za izvor"]);
      await expect(page.getByRole("link", { name: "Odlomak 1 ([izvor])" })).toBeVisible();
      await expect(page.getByRole("link", { name: "2. Ogledna analiza, odlomak 1 ([?])" })).toBeVisible();
      // WEB-V17-FORMAT-CHECK: the form check is real now; the invented text is below the invented 100-word minimum.
      // WEB-PREDAJA-SAZETO: the form check is one card; its list opens under it.
      await openWorkFolds(page, ["Pravila oblika"]);
      await expect(page.getByText(/Broj riječi: odstupa\. \d+ riječi, najmanje 100\./)).toBeVisible();
      await expect(page.getByText("Savjetodavno: provjera oblika ne zaustavlja predaju.")).toBeVisible();
      // WEB-PREDAJA-SAZETO: the pastes are one line with their count; the list and its note open under it.
      await expect(page.locator("summary").filter({ hasText: "Lijepljenje" })).toContainText(/Iznad praga: \d+|Nema lijepljenja iznad praga\./);
      await openWorkFolds(page, ["Lijepljenje"]);
      await expect(page.getByText(/Možete dodati oznaku podrijetla\. Nije obavezno\./)).toBeVisible();
      await openAllFolds(page);
      // Opening the folds leaves the page scrolled, and a button under the sticky header reads as a small target.
      await page.evaluate(() => window.scrollTo(0, 0));
      await axe(page, info, `pregled-popisi-${width}-${theme}`);
      const next = page.getByRole("button", { name: "Dalje", exact: true });
      await expect(next).not.toHaveAttribute("aria-disabled", "true");
      await next.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${T1}/predaja/slanje$`));
    });
  }
}

for (const width of [390, 1280]) {
  test(`IDE-F3-WEB-PREDAJA-BLOK: too few and too many words are said on steps 3 and 4 and never stop the submission (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    let posts = 0;
    page.on("request", (req) => { if (req.method() === "POST" && req.url().endsWith("/api/v1/submission/v4")) posts += 1; });
    const range = { min: 100 as number | null, max: null as number | null };
    await student(page, { range, submit: { status: 409, body: { status: "not_open" } } });
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/pregled`);
    const note = page.locator("main [data-word-range]");
    await expect(note).toContainText(/Premalo riječi\. Rad ima \d+ riječi, a zadatak traži najmanje 100 riječi\. Nedostaje \d+ riječi?\. To ne zaustavlja predaju\./);
    await expect(page.locator("main").getByRole("link", { name: "Dopuni tekst" })).toHaveAttribute("href", new RegExp(`/student/radni-prostor/${T1}$`));
    await axe(page, info, `raspon-pregled-${width}`);
    await page.getByRole("button", { name: "Dalje", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${T1}/predaja/slanje$`));
    await expect(note.first()).toContainText("Premalo riječi.");
    Object.assign(range, { min: null, max: 3 });
    await page.reload();
    await expect(note.first()).toContainText(/Previše riječi\. Rad ima \d+ riječi, a zadatak traži najviše 3 riječi\./);
    await axe(page, info, `raspon-slanje-${width}`);
    await submitButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Predati rad?" });
    await expect(dialog.locator("[data-word-range=high]")).toContainText("To ne zaustavlja predaju.");
    await axe(page, info, `raspon-potvrda-${width}`);
    await dialog.getByRole("button", { name: "Predaj rad" }).click();
    await expect.poll(() => posts).toBe(1);
  });
}

for (const width of [390, 1280]) {
  test(`PR-7: the dialog says the declaration and the words, and a late submission is confirmed twice, by keyboard (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await student(page, { now: "2026-11-10T12:00:00+01:00", submit: { status: 409, body: { status: "not_open" } } });
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
    await expect(page.getByText(/^Rok je prošao 8\. 11\. 2026\. u 23:59\./)).toBeVisible();
    await submitButton(page).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Predati rad?" });
    await expect(dialog.getByText(/spremljen na poslužitelju, s izjavom\. Riječi: \d+\./)).toBeVisible();
    await expect(dialog.getByText("Rok je prošao, pa će potvrda navesti da je rad predan nakon roka.")).toBeVisible();
    const box = dialog.getByRole("checkbox", { name: "Razumijem da će predaja biti označena kao predaja nakon roka." });
    await expect(box).toBeFocused();
    const send = dialog.getByRole("button", { name: "Predaj rad" });
    await expect(send).toHaveAttribute("aria-disabled", "true");
    await axe(page, info, `predati-rad-kasno-${width}`);
    await page.keyboard.press("Space");
    await expect(send).not.toHaveAttribute("aria-disabled", "true");
    await send.click();
    // Daniel's answer 3: the assignment does not take a late submission (409 not_open): a panel of its own.
    await expect(page.getByRole("heading", { name: "Predaja nije otvorena" })).toBeVisible();
    await expect(page.getByText(/Rok je bio 8\. 11\. 2026\. u 23:59\. Obratite se nastavniku kolegija\./)).toBeVisible();
    await expect(submitButton(page)).toHaveCount(0);
    await axe(page, info, `predaja-nije-otvorena-${width}`);
  });
}

for (const width of [390, 1280]) {
  test(`F4-PRE-R01: an assignment without late submission says so on steps 3 and 4 before the click (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    let posts = 0;
    page.on("request", (req) => { if (req.method() === "POST" && req.url().endsWith("/api/v1/submission/v4")) posts += 1; });
    await student(page, { now: "2026-11-10T12:00:00+01:00", late: { allowed: false, exceptionsUntil: [] } });
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/pregled`);
    await expect(page.getByText(/^Predaja za ovaj zadatak više nije otvorena\. Rok je bio 8\. 11\. 2026\. u 23:59\./)).toBeVisible();
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
    await expect(page.getByText(/^Predaja za ovaj zadatak više nije otvorena\./)).toBeVisible();
    await expect(page.getByText("Zadatak ne dopušta predaju nakon roka.", { exact: false })).toBeVisible();
    await expect(submitButton(page)).toHaveAttribute("aria-disabled", "true");
    await axe(page, info, `predaja-zatvorena-${width}`);
    await submitButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Predati rad?" })).toHaveCount(0);
    expect(posts).toBe(0);
  });
}

test("F4-PRE-R01: an open late-submission exception is the deadline that counts, and a permitted late one is said", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await student(page, { now: "2026-11-10T12:00:00+01:00", late: { allowed: false, exceptionsUntil: [EXCEPTION_UNTIL] } });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  await expect(page.getByText("Rok iznimke")).toBeVisible();
  await expect(submitButton(page)).not.toHaveAttribute("aria-disabled", "true");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await student(page, { now: "2026-11-10T12:00:00+01:00", late: { allowed: true, exceptionsUntil: [] } });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  await expect(page.getByText(/Zadatak dopušta predaju nakon roka; predaja će biti označena kao predaja nakon roka\./)).toBeVisible();
});

test("5-M21: the rule and its consequence stand beside the submission before the deadline and after it, and hold nothing", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const late = { allowed: true, consequence: "Najviše dovoljan.", exceptionsUntil: [] };
  await student(page, { late });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  const rule = page.locator("main [data-late-rule]");
  await expect(rule).toHaveCount(3);
  await expect(rule.nth(1)).toContainText("Najviše dovoljan.");
  // OC-45: the deduction the teacher switched on is read before submitting.
  await expect(rule.last()).toContainText("bodovi se umanjuju za 30 %. Umanjenje i ocjenu potvrđuje nastavnik.");
  await expect(submitButton(page)).not.toHaveAttribute("aria-disabled", "true");
  await axe(page, info, "pravilo-kasne-predaje-390");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await student(page, { now: "2026-11-10T12:00:00+01:00", late });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  await expect(page.getByText(/Zadatak dopušta predaju nakon roka;/)).toBeVisible();
  await expect(page.locator('main [data-late-rule="consequence"]')).toContainText("Najviše dovoljan.");
  await expect(submitButton(page)).not.toHaveAttribute("aria-disabled", "true");
});

test("Daniel's answer 3: the teacher's exception is named on steps 3 and 4 with its deadline", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await student(page, { now: "2026-11-10T12:00:00+01:00", exception: true });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/pregled`);
  await expect(page.getByText(/nastavnik je za Vas iznimno odobrio kasnu predaju do 12\. 11\. 2026\. u 23:59/i)).toBeVisible();
  await expect(page.getByText("Iznimka do 12. 11. 2026.")).toBeVisible();
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  await expect(page.getByText("Rok iznimke")).toBeVisible();
  await submitButton(page).click();
  await expect(page.getByRole("dialog", { name: "Predati rad?" }).getByRole("checkbox")).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`PR-8: a refused submission is its own panel without "Predaj rad" (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await student(page, { submit: { status: 409, body: { status: "blocked", reason: "no_evidence" } } });
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
    await submitButton(page).click();
    await page.getByRole("dialog", { name: "Predati rad?" }).getByRole("button", { name: "Predaj rad" }).click();
    await expect(page.getByRole("heading", { name: "Predaja nije prihvaćena" })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "na poslužitelju nema zapisa ovog rada" })).toBeVisible();
    await expect(page.getByText("Rad nije predan. Tekst je spremljen na uređaju.")).toBeVisible();
    await expect(submitButton(page)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Otvori radni prostor" })).toBeVisible();
    // Nothing unconfirmed on this device: the workspace would say "Spremljeno na poslužitelju".
    const retry = page.getByRole("button", { name: "Pokušaj ponovno" });
    await expect(retry).not.toHaveAttribute("aria-disabled", "true");
    await axe(page, info, `predaja-odbijena-${width}`);
    await retry.focus();
    await page.keyboard.press("Enter");
    await expect(submitButton(page)).toBeVisible();
  });
}

test("PR-9: an unknown outcome is one message, read again when the connection returns, never offering 'Predaj rad'", async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const reads = await student(page, { submit: { status: 503, body: { status: "unavailable", stage: "signing" } }, state: 503 });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  await submitButton(page).click();
  await page.getByRole("dialog", { name: "Predati rad?" }).getByRole("button", { name: "Predaj rad" }).click();
  await expect(page.getByText("Odgovor poslužitelja nije stigao, pa ishod predaje nije poznat. Rad je možda predan.")).toBeVisible();
  await expect(page.getByText(/Pokušaj 1 od 3\./)).toBeVisible();
  await expect(submitButton(page)).toHaveCount(0);
  await axe(page, info, "predaja-nepoznato");
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(page.getByText(/Pokušaj 2 od 3\./)).toBeVisible();
  expect(reads.state).toBeGreaterThanOrEqual(1);
  await page.getByRole("button", { name: "Provjeri stanje predaje" }).click();
  await expect(page.getByText(/Pokušaj 3 od 3\./)).toBeVisible();
  await page.getByRole("button", { name: "Provjeri stanje predaje" }).click();
  await expect(page.getByText("Stanje predaje nije moguće pročitati ni nakon trećeg pokušaja. Rad je možda predan; tekst rada nije zahvaćen.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prijavi problem" })).toBeVisible();
  await expect(submitButton(page)).toHaveCount(0);
  await axe(page, info, "predaja-nepoznato-treci");
});

for (const width of [320, 390, 1440]) test("final revision review before submission at " + width, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 320 ? 640 : width === 390 ? 844 : 960 });
  await student(page);
  const createdAt = "2026-11-05T11:20:00.000Z";
  const id = "00000000-0000-4000-8000-00000000e401";
  await page.route("**/works/*/revision-due", route => route.fulfill({ json: {
    returned: { round: 1, revisionDueAt: null, returnedAt: createdAt },
  } }));
  await page.route("**/student/assignments/*/submission/history", route => route.fulfill({ json: {
    withdrawalAllowed: false, dueAt: EXCEPTION_UNTIL,
    events: [{ kind: "submission", id, submissionId: id, attempt: 1, revision: 1, at: createdAt, afterDeadline: false, receipt: null }],
  } }));
  let comparisons = 0;
  await page.route("**/works/*/compare?*", route => {
    comparisons++;
    expect(new URL(route.request().url()).searchParams.get("from")).toBe("1");
    return route.fulfill({ json: { from: 1, to: 2, blocks: [
      { kind: "paragraph", change: "removed", text: "U radu uspoređujem dva portala." },
      { kind: "paragraph", change: "added", text: "U radu uspoređujem tri lokalna portala." },
    ] } });
  });
  const response = { seq: 1, kind: "response", state: "revised", text: "Dopunjen je uvod.", createdAt };
  const accepted = { seq: 2, kind: "decision", state: "accepted", text: null, createdAt };
  const items = ["Dodaj izvor.", "Dopuni uvod.", "Objasni uzorak."].map((text, i) => ({
    id: "00000000-0000-4000-8000-00000000e41" + i, position: i + 1, text, nodeId: null,
    steps: i === 0 ? [] : i === 1 ? [response] : [response, accepted],
  }));
  await page.route("**/works/*/revision-plans", route => route.fulfill({ json: {
    plans: [{ id, revision: 1, createdAt, items }],
  } }));
  await page.route("**/comments/list", route => route.fulfill({ json: { comments: [
    { threadId: id, commentId: id, position: 1, authorRole: "teacher", isOwn: false,
      body: "Koji je izvor podataka?", anchor: null, state: "open", createdWindow: createdAt, deletedWindow: null, revision: 1 },
  ] } }));
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  await setTheme(page, "dark");
  const review = page.getByRole("region", { name: "Pregled dorade" });
  await expect(review).toContainText("Prihvaćeno 1 od 3");
  expect(comparisons).toBe(0);
  await review.getByText("Izmjene teksta od zadnje predaje").click();
  await expect(review.locator("ins").first()).toBeVisible();
  for (const [label, value] of [["Otvoreni komentari nastavnika", "Koji je izvor podataka?"], ["Za doradu", "1. Dodaj izvor."],
    ["Čeka pregled nastavnika", "Dopunjen je uvod."]] as const) {
    await review.locator("summary").filter({ hasText: label }).click();
    await expect(review.getByText(value, { exact: true })).toBeVisible();
  }
  expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await submitButton(page).click();
  await expect(page.getByRole("dialog", { name: "Predati rad?" })).toBeVisible();
});

test("final revision review stays hidden for a first submission", async ({ page }) => {
  await student(page);
  await page.route("**/works/*/revision-due", route => route.fulfill({ json: { returned: null } }));
  const read = page.waitForResponse(r => r.url().endsWith("/revision-due"));
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  await read;
  await expect(submitButton(page)).toBeEnabled();
  await expect(page.getByRole("region", { name: "Pregled dorade" })).toHaveCount(0);
});

test("final revision review keeps the editor confirmation available if the plan fails", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = generatedServer("prototip");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20000 });
  await page.route("**/api/v1/evidence/open", route => route.fulfill({ json: OPENED }));
  await page.route("**/declaration-v3", route => route.fulfill({ json: CONFIRMED }));
  await page.route("**/works/*/revision-due", route => route.fulfill({ json: {
    returned: { round: 1, revisionDueAt: null, returnedAt: "2026-11-05T11:20:00.000Z" },
  } }));
  await page.route("**/works/*/revision-plans", route => route.fulfill({ status: 503, json: { status: "unavailable" } }));
  await page.route("**/comments/list", route => route.fulfill({ json: { comments: [] } }));
  await page.getByRole("banner", { name: "Zadatak i prikaz" }).getByRole("link", { name: /^Predaj rad/ }).click();
  const dialog = page.getByRole("dialog", { name: "Predaj rad", exact: true });
  await expect(dialog.getByText("Plan dorade nije dostupan.")).toBeVisible();
  const next = dialog.getByRole("button", { name: "Potvrdi predaju" });
  await page.setViewportSize({ width: 320, height: 640 });
  await next.scrollIntoViewIfNeeded();
  await expect(next).toBeInViewport({ ratio: 0.99 });
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await next.click();
  const confirm = page.getByRole("dialog", { name: "Predati rad?" });
  const submit = confirm.getByRole("button", { name: "Predaj rad", exact: true });
  for (const [width, height] of [[320, 640], [568, 320], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport({ ratio: 0.99 });
    expect(await confirm.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await submit.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  }
});

/** The panel's work tab, where "Predaja rada" stands; on a phone the panel is a drawer that mounts when it is opened. */
async function openWorkTab(page: Page, phone: boolean) {
  if (phone) await page.locator('[data-student-dock=""] [data-dock="sources"]').click();
  const panel = phone ? page.getByRole("dialog", { name: "Bočni panel" }) : page;
  await panel.getByRole("tab", { name: /^Rad/ }).click();
  await expect(panel.getByRole("region", { name: "Predaja rada" })).toBeVisible();
}

for (const width of [400, 1280]) {
  test(`the editor says after the deadline that the work can still be submitted, only when the server takes it (${width} px)`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    const now = "2026-11-10T12:00:00+01:00";
    const row = page.getByRole("region", { name: "Predaja rada", exact: true }).getByRole("link");
    const note = row.getByText("Rok je prošao, predaja je još moguća", { exact: true });
    const open = async (allowed: boolean) => {
      await student(page, { now, late: { allowed, exceptionsUntil: [] } });
      const read = page.waitForResponse((r) => r.url().endsWith("/late-submission-exceptions"), { timeout: 45_000 });
      await startWithEditorPanel(page);
      await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
      await skipGuide(page);
      await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
      await openWorkTab(page, width === 400);
      await read;
    };
    await open(false);
    await expect(note).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await open(true);
    await expect(note).toHaveCount(1);
    await expect(row).toHaveAccessibleName(/^Predaja rada\. Rok je prošao, predaja je još moguća/);
    await expect(page.getByRole("note").filter({ hasText: "Rok je prošao" })).toHaveCount(0);
    await note.scrollIntoViewIfNeeded();
    await expect(note).toBeInViewport({ ratio: 0.99 });
    // The row is drawn as its neighbour with a second line. The narrower panel at 1280 px has no room for the sentence
    // beside the count, so there it takes two lines and only the height differs.
    const drawn = (target: typeof row) => target.evaluate((el, oneLine) => {
      const small = getComputedStyle(el.querySelector("small")!), box = getComputedStyle(el);
      return [oneLine ? Math.round(el.getBoundingClientRect().height) : null, box.padding, box.borderBottom, small.fontSize, small.color, small.lineHeight];
    }, width === 400);
    expect(await drawn(row)).toEqual(await drawn(page.getByRole("button", { name: /od 50 priloga/ })));
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `rok-prosao-${width}-${theme}`);
    }
  });
}
