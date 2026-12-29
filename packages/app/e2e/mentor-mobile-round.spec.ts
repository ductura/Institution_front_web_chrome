// The system test exercises the real institution API. Here two isolated touch contexts
// exchange one synthetic receipt, a whole-work return, and a second receipt via the UI.
import { expect, installDefaultRoutes, test, type Page } from "./fixtures/test";
import { DOKUMENT_T1 as doc } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

test.use({ hasTouch: true });

const steps = `/aplikacija/student/radni-prostor/${T1}/predaja/`;
const studentId = "00000000-0000-4000-8000-0000000000e1";
const note = "Objasnite kako je izmjerena količina vode.";
const due = "2026-12-14T22:59:00.000Z";
const returnedAt = "2026-11-05T22:59:00.000Z";
const id = "00000000-0000-4000-8000-000000000a06";

async function submit(page: Page) {
  await page.getByRole("main").getByRole("button", { name: "Predaj rad", exact: true }).tap();
  const confirm = page.getByRole("dialog", { name: "Predati rad?" }).getByRole("button", { name: "Predaj rad" });
  await expect(confirm).toBeInViewport({ ratio: 0.99 });
  await confirm.tap();
  await expect(page).toHaveURL(new RegExp(steps + "potvrda(\\?|$)"));
  await expect(page.getByTestId("my-submissions")).toBeVisible();
}

test("a whole-work return survives phone rotation and produces a second receipt without a paragraph reply", async ({ page: student, browser, baseURL }) => {
  test.setTimeout(90000);
  const phone = { width: 320, height: 568 };
  await student.setViewportSize({ width: 390, height: 844 });
  const teacher = await browser.newPage({ baseURL, hasTouch: true, viewport: phone, serviceWorkers: "block" });
  await installDefaultRoutes(teacher);
  const writes: string[] = [];
  let instruction: { comment: string; revisionDueAt: string } | undefined;
  let earlier: { submissionId: string; receipt: unknown } | undefined;
  let server = generatedServer("puno");
  await student.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await teacher.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await student.route("**/api/v1/**", route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "POST" && (path === "/api/v1/submission/v4" || path.endsWith("/revision-send"))) writes.push(path);
    if (instruction && path.endsWith("/notifications/returned-for-revision")) return route.fulfill({ json: {
      notifications: [{ id, targetId: T1, documentId: doc, ...instruction, createdAt: returnedAt, readAt: null }], nextBefore: null,
    } });
    if (instruction && path === `/api/v1/works/${doc}/revision-due`) return route.fulfill({ json: {
      returned: { round: 1, revisionDueAt: instruction.revisionDueAt, returnedAt },
    } });
    const answer = server.answer("student", req.method(), path, req.postData());
    if (answer === "hang") return;
    if (!instruction || !earlier || !answer.body) return route.fulfill(answer);
    // Each fresh VIZ server starts its numbering at one. Keep the two submissions
    // distinct even if the user submitted exactly the same document revision.
    const body = answer.body.replaceAll(earlier.submissionId, "5b0c3e2a-7d14-4f6b-9a8e-1c2d3e4f5a02");
    if (path.endsWith("/submission/history")) {
      const history = JSON.parse(body);
      if (history.events.length) history.events[0].attempt = 2;
      history.events.unshift(earlier);
      return route.fulfill({ json: history });
    }
    return route.fulfill({ ...answer, body });
  });
  try {
    await student.goto(steps + "slanje");
    await submit(student);
    const historyPath = `/api/v1/student/assignments/${T1}/submission/history`;
    const initial = server.answer("student", "GET", historyPath);
    if (initial === "hang") throw new Error("Missing first receipt");
    const [first] = JSON.parse(String(initial.body)).events;
    expect(first.receipt.payload).toMatchObject({ documentId: doc, assignmentId: T1, principalId: studentId });
    earlier = first;
    // Release the previous screen before switching roles on memory-constrained runners.
    await student.goto("about:blank");
    await teacher.route("**/api/v1/**", route => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (path === `/api/v1/teacher/works/${doc}`) return route.fulfill({ json: {
        documentId: doc, assignmentId: T1, studentId, studentName: "Iva Ogledna", prevDocumentId: null, nextDocumentId: null, state: "predano",
      } });
      if (path === `/api/v1/teacher/assignments/${T1}/students/${studentId}/submission`) {
        return route.fulfill({ json: instruction ? { state: "none" } : { state: "potvrdeno", receipt: first.receipt } });
      }
      if (path.endsWith("/revision-requests/list")) return route.fulfill({ json: { requests: [] } });
      if (path === `/api/v1/works/${doc}/return-for-revision`) {
        expect(req.method()).toBe("POST");
        writes.push(path);
        const body = req.postDataJSON();
        expect(body).toMatchObject({ comment: note, revisionDueAt: due });
        if ("expectedSubmissionId" in body) expect(body.expectedSubmissionId).toBe(first.submissionId);
        instruction = { comment: body.comment, revisionDueAt: body.revisionDueAt };
        server = generatedServer("puno");
        return route.fulfill({ json: { id, round: 1, state: "returned_for_revision", returnedAt, ...instruction } });
      }
      const result = server.answer("teacher", req.method(), path, req.postData());
      return result === "hang" ? undefined : route.fulfill(result);
    });
    await teacher.goto(`/aplikacija/nastavnik/rad/${doc}/predaja`);
    await teacher.getByRole("button", { name: "Zatraži doradu" }).tap();
    const dialog = teacher.getByRole("dialog", { name: "Zatražiti doradu?" });
    const text = dialog.getByLabel("Što treba doraditi");
    await text.fill(note);
    await dialog.getByLabel("Rok za doradu").fill("14. 12. 2026.");
    for (const viewport of [{ width: 568, height: 320 }, phone]) {
      await teacher.setViewportSize(viewport);
      await expect(text).toHaveValue(note);
      await expect(dialog.getByLabel("Rok za doradu")).toHaveValue("14. 12. 2026.");
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    await dialog.getByRole("button", { name: "Pošalji zahtjev" }).tap();
    await expect(dialog).toBeHidden();
    await teacher.goto("about:blank");
    await student.goto(steps + "izjava");
    const notice = student.getByRole("main").locator("section").filter({ has: student.getByRole("heading", { name: "Rad je kod Vas: dorada" }) });
    await expect(notice).toContainText(note);
    await notice.getByRole("link", { name: "Otvori predaju dorađenog rada" }).tap();
    await expect(student).toHaveURL(steps + "slanje");
    await expect(notice).toContainText(note);
    await expect(notice.getByRole("button", { name: "Pošalji doradu" })).toHaveCount(0);
    await submit(student);
    const rows = student.getByTestId("my-submissions").locator("> li");
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("Predaja 2, ");
    await expect(rows.first()).toContainText("Posljednja zabilježena predaja.");
    await expect(rows.last()).toContainText("Predaja 1, ");
    await expect(rows.last()).not.toContainText("Posljednja zabilježena predaja.");
    expect(writes).toEqual(["/api/v1/submission/v4", `/api/v1/works/${doc}/return-for-revision`, "/api/v1/submission/v4"]);
  } finally {
    await teacher.close();
  }
});
