// NF-N-SKUPNO-WEB: the checkboxes of the submissions table and the student list, the bar "Produlji rok" / "Vrati na
// doradu" / "Objavi komentare", the dialog with the chosen names and the consequence, and the outcome per student. The
// selection leaves only after the server's answer (B-6). Keyboard only, axe against WCAG A and AA, on a fake API with
// invented people; every other /api/v1 read answers 404.
import AxeBuilder from "@axe-core/playwright";

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { fakeServer } from "./a11y/fake-server";
import { expect, test, type Page } from "./fixtures/test";

const ASSIGNMENT = "a5000000-0000-4000-8000-000000000001";
const COURSE = "c7000000-0000-4000-8000-000000000003";
const ANA = "b6000000-0000-4000-8000-000000000001";
const SIME = "b6000000-0000-4000-8000-000000000002";
const ANA_SUBMISSION = "c7000000-0000-4000-8000-000000000001";
const SIME_SUBMISSION = "c7000000-0000-4000-8000-000000000002";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

type Sent = { path: string; body: Record<string, unknown> };

async function session(page: Page, answer: "ok" | "down" = "ok") {
  await fakeServer(page, "teacher");
  const sent: Sent[] = [];
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/submissions`, (route) => route.fulfill(json({ submissions: [
    { studentId: SIME, documentId: "izmisljeni-rad-sime", submitted: true, revision: 1, requestedMinute: "2026-12-15T21:30:00.000Z", afterDeadline: false },
    { studentId: ANA, documentId: "izmisljeni-rad-ana", submitted: true, revision: 1, requestedMinute: "2026-12-15T22:00:00.000Z", afterDeadline: false },
  ] })));
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/overview`, (route) => route.fulfill(json({ students: [
    { studentId: SIME, givenName: "Šime", familyName: "Novak", groupName: null, submitted: true, requestedMinute: "2026-12-15T21:30:00.000Z", afterDeadline: false, evidenceRecord: null },
    { studentId: ANA, givenName: "Ana", familyName: "Kovač", groupName: null, submitted: true, requestedMinute: "2026-12-15T22:00:00.000Z", afterDeadline: false, evidenceRecord: null },
  ] })));
  await page.route(`**/api/v1/teacher/courses/${COURSE}/students`, (route) => route.fulfill(json({ students: [
    { studentId: SIME, givenName: "Šime", familyName: "Novak", groupName: null, assignments: [{ assignmentId: ASSIGNMENT, documentId: "izmisljeni-rad-sime", workState: "submitted", title: "Ogledni esej", workType: "essay" }] },
    { studentId: ANA, givenName: "Ana", familyName: "Kovač", groupName: null, assignments: [{ assignmentId: ASSIGNMENT, documentId: "izmisljeni-rad-ana", workState: "submitted", title: "Ogledni esej", workType: "essay" }] },
  ] })));
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/submission-ids`, route => {
    expect(route.request().method()).toBe("POST");
    const { documentIds } = route.request().postDataJSON() as { documentIds: string[] };
    return route.fulfill(json({ items: documentIds.map(documentId => ({
      documentId, revision: 1, submissionId: documentId === "izmisljeni-rad-ana" ? ANA_SUBMISSION : SIME_SUBMISSION,
    })) }));
  });
  const bulk = (suffix: string, build: (body: Record<string, unknown>) => unknown) =>
    page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/${suffix}`, (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      sent.push({ path: new URL(route.request().url()).pathname, body });
      return answer === "down" ? route.fulfill(json({ code: "unavailable" }, 503)) : route.fulfill(json(build(body)));
    });
  await bulk("comments-publish", (body) => ({ items: (body.documentIds as string[]).map((documentId) => ({ documentId, outcome: "published", published: 2 })) }));
  await bulk("deadline-extensions/some", (body) => ({ items: (body.studentIds as string[]).map((studentId, i) => i === 0
    ? { studentId, outcome: "skipped", reason: "not_later" }
    : { studentId, outcome: "extended", existingSubmissionsUnchanged: false, extension: {
      id: "e1000000-0000-4000-8000-000000000001", scope: "one", studentId, previousDueAt: "2026-12-10T10:00:00.000Z", dueAt: body.dueAt, reasonId: body.reasonId,
      createdBy: "d0000000-0000-4000-8000-000000000001", createdAt: "2026-12-11T10:00:00.000Z" } }) }));
  return sent;
}

async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);
}

test("submissions: keyboard-only selection, dialog with the names, outcome per student, selection gone after the answer", async ({ page }) => {
  const sent = await session(page);
  await page.goto(`/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`);
  const count = page.getByTestId("skupno-count");
  await expect(count).toHaveText("Nitko nije odabran.");
  await expect(page.getByRole("button", { name: "Objavi komentare" })).toHaveCount(0);
  await axeClean(page);

  const box = page.getByRole("checkbox", { name: "Odaberi: Šime Novak" });
  await box.focus();
  await page.keyboard.press("Space");
  await expect(box).toBeChecked();
  await page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" }).check();
  await expect(count).toHaveText("Odabrano: 2 studenta.");

  await page.getByRole("button", { name: "Objavi komentare" }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Objava komentara" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId("skupno-names").getByRole("listitem")).toHaveText(["Ana Kovač", "Šime Novak"]);
  await expect(dialog).toContainText("Objavljeni komentari ne mogu se povući.");
  expect(sent).toEqual([]);
  await axeClean(page);

  await dialog.getByRole("button", { name: "Objavi komentare" }).click();
  await expect(dialog.getByTestId("skupno-result").getByRole("listitem")).toHaveText([
    "Ana Kovač: objavljeno komentara: 2.", "Šime Novak: objavljeno komentara: 2.",
  ]);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.body.documentIds).toEqual(["izmisljeni-rad-ana", "izmisljeni-rad-sime"]);
  expect(sent[0]!.body.expectedSubmissionIds).toEqual([ANA_SUBMISSION, SIME_SUBMISSION]);
  await axeClean(page);
  await dialog.locator(":scope > header").getByRole("button", { name: "Zatvori", exact: true }).click();
  await expect(count).toHaveText("Nitko nije odabran.");
});

for (const width of [1440, 1250, 1050, 400]) {
  test(`submissions: the row checkbox is a target of at least 44 px at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await session(page);
    await page.goto(`/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`);
    const box = page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" });
    const target = page.locator("label").filter({ has: box });
    await target.scrollIntoViewIfNeeded();
    const area = (await target.boundingBox())!;
    expect(area.width).toBeGreaterThanOrEqual(44);
    expect(area.height).toBeGreaterThanOrEqual(44);
    // Both outer edges select: neither the name nor the phone's back swipe covers the target.
    await page.mouse.click(area.x + 1, area.y + area.height / 2);
    await expect(box).toBeChecked();
    // The bulk actions appear with the first choice and move the rows down.
    const moved = (await target.boundingBox())!;
    await page.mouse.click(moved.x + moved.width - 1, moved.y + moved.height / 2);
    await expect(box).not.toBeChecked();
  });
}

test("submissions: the selection stays when the server does not answer, and the same key is sent again", async ({ page }) => {
  const sent = await session(page, "down");
  await page.goto(`/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`);
  await page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" }).check();
  await page.getByRole("button", { name: "Objavi komentare" }).click();
  const dialog = page.getByRole("dialog", { name: "Objava komentara" });
  await dialog.getByRole("button", { name: "Objavi komentare" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Ishod nije poznat");
  // The same dialog sends again with the same key, so a repeated send does not repeat the action.
  await dialog.getByRole("button", { name: "Objavi komentare" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Ishod nije poznat");
  expect(sent).toHaveLength(2);
  expect(sent[1]!.body.requestKey).toBe(sent[0]!.body.requestKey);
  await dialog.getByRole("button", { name: "Odustani" }).click();
  await expect(page.getByTestId("skupno-count")).toHaveText("Odabrano: 1 student.");
  await expect(page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" })).toBeChecked();
});

test("submissions: extending the deadline asks for the date and the reason, and says who was skipped", async ({ page }) => {
  const sent = await session(page);
  await page.goto(`/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`);
  await page.getByRole("checkbox", { name: "Odaberi sve prikazane" }).check();
  await page.getByRole("button", { name: "Produlji rok" }).click();
  const dialog = page.getByRole("dialog", { name: "Produljenje roka" });
  const send = dialog.getByRole("button", { name: "Produlji rok" });
  await expect(send).toBeDisabled();
  await dialog.getByLabel("Novi rok").fill("20. 12. 2026. 23:59");
  await dialog.getByLabel("Razlog").selectOption("technical");
  await expect(send).toBeEnabled();
  await axeClean(page);
  await send.click();
  await expect(dialog.getByTestId("skupno-summary")).toHaveText("Obrađeno: 1, preskočeno: 1.");
  await expect(dialog.getByTestId("skupno-result").getByRole("listitem")).toHaveText([
    "Ana Kovač: preskočeno, novi rok nije kasniji od roka koji sada vrijedi.", "Šime Novak: rok je produljen.",
  ]);
  expect(sent[0]!.body).toMatchObject({ scope: "some", dueAt: "2026-12-20T22:59:00.000Z", reasonId: "technical", studentIds: [ANA, SIME] });
});

test("student list: the actions wait for an assignment and act on the chosen one; axe finds nothing", async ({ page }) => {
  const sent = await session(page);
  // The list takes the shown revision of each work from the submissions of the course's own assignments.
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [{
    id: COURSE, name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "prohibited", aiLevelKey: "prohibited",
    assignments: [{ id: ASSIGNMENT, title: "Ogledni esej", workType: "essay", opensAt: "2026-10-01T08:00:00.000Z",
      dueAt: "2026-12-15T22:59:00.000Z", currentVersion: 1, enrolledStudents: 2, requestKey: "7b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e" }],
  }] })));
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${COURSE}/popis-studenata`);
  await page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" }).check();
  await expect(page.getByRole("button", { name: "Objavi komentare" })).toBeDisabled();
  await page.getByLabel("Zadatak za radnju").selectOption(ASSIGNMENT);
  await expect(page.getByRole("button", { name: "Objavi komentare" })).toBeEnabled();
  await axeClean(page);
  await page.getByRole("button", { name: "Objavi komentare" }).click();
  const dialog = page.getByRole("dialog", { name: "Objava komentara" });
  await expect(dialog.getByTestId("skupno-names").getByRole("listitem")).toHaveText(["Ana Kovač"]);
  await dialog.getByRole("button", { name: "Objavi komentare" }).click();
  await expect(dialog.getByTestId("skupno-result").getByRole("listitem")).toHaveText(["Ana Kovač: objavljeno komentara: 2."]);
  expect(sent[0]!.body.documentIds).toEqual(["izmisljeni-rad-ana"]);
  expect(sent[0]!.body.expectedSubmissionIds).toEqual([ANA_SUBMISSION]);
});

test.describe("mobile bulk return", () => {
  test.use({ hasTouch: true });

  test("binds each displayed submission and keeps the draft after conflict", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await session(page);
    let unavailable = true;
    await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/submission-ids`, route => unavailable
      ? route.fulfill({ status: 503, json: { code: "unavailable" } }) : route.fallback());
    const writes: unknown[] = [];
    await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/returns-for-revision`, route => {
      expect(route.request().method()).toBe("POST");
      writes.push(route.request().postDataJSON());
      return route.fulfill({ status: 409, json: { error: "conflict", code: "conflict", messageKey: "errors.conflict",
        status: 409, requestId: "00000000-0000-4000-8000-0000005b000e" } });
    });

    await page.goto("/aplikacija/nastavnik/zadatak/" + ASSIGNMENT + "/predaje");
    await expect(page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" })).toBeVisible();
    const selectAll = page.getByRole("checkbox", { name: "Odaberi sve prikazane" });
    await selectAll.tap();
    const open = page.getByTestId("skupno-bar").getByRole("button", { name: "Vrati na doradu" });
    const retry = page.getByRole("button", { name: "Ponovno provjeri predaje" });
    await expect(retry).toBeVisible();
    await expect(open).toBeDisabled();
    unavailable = false;
    await retry.tap();
    await open.tap();
    const dialog = page.getByRole("dialog", { name: "Vraćanje na doradu" });
    await expect(dialog.getByTestId("skupno-names").getByRole("listitem")).toHaveText(["Ana Kovač", "Šime Novak"]);
    const comment = "Dopunite obrazloženje odabira teme.";
    const due = "20. 12. 2030. 23:59";
    const note = dialog.getByLabel("Komentar studentu");
    const date = dialog.getByLabel("Rok dorade");
    await note.fill(comment);
    await date.fill(due);
    const send = dialog.getByRole("button", { name: "Vrati na doradu" });
    await expect(send).toBeEnabled();
    expect(writes).toEqual([]);
    await send.tap();
    const warning = dialog.getByRole("alert");
    await expect(warning).toContainText("Osvježite popis");
    for (const [width, height] of [[568, 320], [320, 568]] as const) {
      await page.setViewportSize({ width, height });
      await expect(warning).toBeVisible();
      await expect(note).toHaveValue(comment);
      await expect(date).toHaveValue(due);
      await expect(send).toBeDisabled();
      await expect(dialog.getByTestId("skupno-result")).toHaveCount(0);
      await expect.poll(() => dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    await dialog.getByRole("button", { name: "Odustani" }).tap();
    await expect(selectAll).toBeChecked();
    await open.tap();
    await expect(note).toHaveValue(comment);
    await expect(date).toHaveValue(due);
    await expect(send).toBeEnabled();
    // Both works have the same revision number, but distinct submissions in name order.
    expect(writes).toEqual([{ requestKey: expect.any(String), comment, revisionDueAt: "2030-12-20T22:59:00.000Z",
      documentIds: ["izmisljeni-rad-ana", "izmisljeni-rad-sime"], expectedSubmissionIds: [ANA_SUBMISSION, SIME_SUBMISSION] }]);
  });

  test("refreshes revision 1 to 2 on touch and only resends the draft after explicit confirmation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await session(page);
    const base = `**/api/v1/teacher/assignments/${ASSIGNMENT}`;
    const replacement = "c7000000-0000-4000-8000-000000000033";
    const documentId = "izmisljeni-rad-ana";
    const writes: Record<string, unknown>[] = [];
    await page.route(base + "/submissions", route => writes.length === 0 ? route.fallback() :
      route.fulfill(json({ submissions: [
        { studentId: SIME, documentId: "izmisljeni-rad-sime", submitted: true, revision: 1, requestedMinute: "2026-12-15T21:30:00.000Z", afterDeadline: false },
        { studentId: ANA, documentId, submitted: true, revision: 2, requestedMinute: "2026-12-16T22:00:00.000Z", afterDeadline: false },
      ] })));
    await page.route(base + "/submission-ids", route => {
      if (!writes.length) return route.fallback();
      const { documentIds } = route.request().postDataJSON() as { documentIds: string[] };
      return route.fulfill(json({ items: documentIds.map(id => id === documentId
        ? { documentId: id, revision: 2, submissionId: replacement }
        : { documentId: id, revision: 1, submissionId: SIME_SUBMISSION }) }));
    });
    await page.route(base + "/returns-for-revision", route => {
      expect(route.request().method()).toBe("POST");
      writes.push(route.request().postDataJSON());
      return route.fulfill(json({ error: "conflict", code: "conflict", messageKey: "errors.conflict",
        status: 409, requestId: "00000000-0000-4000-8000-0000005b000e" }, 409));
    });

    await page.goto(`/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`);
    const ana = page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" });
    const bar = page.getByTestId("skupno-bar");
    const open = bar.getByRole("button", { name: "Vrati na doradu" });
    const dialog = page.getByRole("dialog", { name: "Vraćanje na doradu" });
    const send = dialog.getByRole("button", { name: "Vrati na doradu" });
    const comment = "Provjerite zaključak.";
    const due = "20. 12. 2030. 23:59";
    await ana.tap();
    await open.tap();
    await dialog.getByLabel("Komentar studentu").fill(comment);
    await dialog.getByLabel("Rok dorade").fill(due);
    await send.tap();
    await expect(dialog.getByRole("alert")).toContainText("Osvježite popis");
    // The second read then says which submission is new and leads to it, without losing the refresh instruction.
    await expect(dialog.getByRole("alert")).toContainText("Stigla je nova predaja.");
    await expect(dialog.getByRole("alert")).toContainText("Osvježite popis");
    await expect(dialog.getByTestId("skupno-newer").getByRole("link")).toHaveText(["Ana Kovač, otvori rad u novoj kartici"]);
    await expect(dialog.getByLabel("Komentar studentu")).toHaveValue(comment);
    expect(writes).toHaveLength(1);
    await page.setViewportSize({ width: 568, height: 320 });
    await dialog.getByRole("button", { name: "Odustani" }).tap();
    const refresh = bar.getByRole("button", { name: "Osvježi popis predaja" });
    await expect(refresh).toBeVisible();
    await expect(open).toBeDisabled();
    await refresh.tap();
    await expect(page.getByText("Revizija 2", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(ana).toBeChecked();
    await open.tap();
    await expect(dialog.getByTestId("skupno-names").getByRole("listitem")).toHaveText(["Ana Kovač"]);
    await expect(dialog.getByLabel("Komentar studentu")).toHaveValue(comment);
    await expect(dialog.getByLabel("Rok dorade")).toHaveValue(due);
    const expected = { requestKey: expect.any(String), comment, revisionDueAt: "2030-12-20T22:59:00.000Z", documentIds: [documentId] };
    expect(writes).toEqual([{ ...expected, expectedSubmissionIds: [ANA_SUBMISSION] }]);
    await send.tap();
    await expect(dialog.getByRole("alert")).toContainText("Osvježite popis");
    expect(writes).toHaveLength(2);
    expect(writes[1]).toEqual({ ...expected, expectedSubmissionIds: [replacement] });
    expect(writes[1]!.requestKey).not.toBe(writes[0]!.requestKey);
  });
});
