// The current submission, read on request from the short mobile story.
import { readFileSync } from "node:fs";
import { annotatedReplay, ASSIGNMENT_ID, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

type Vector = { route: string; name: string; response: { body: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const body = (route: string, name: string) => vectors.find(v => v.route === route && v.name === name)!.response.body;

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

for (const role of ["teacher", "student"] as const) {
  test(`${role} can read the entire negative declaration without moving focus`, async ({ page }) => {
    const record = await annotatedReplay();
    const { path } = await serveReplay(page, role, record, "valid", [3]);
    const work = body("teacher.work.get", "middle-work");
    const assignmentId = ASSIGNMENT_ID;
    const documentId = record.workId;
    if (role === "teacher") await page.route("**/api/v1/teacher/works/" + documentId, r => r.fulfill({ json: {
      ...work, assignmentId, documentId, studentName: "Ogledni student", state: "predano", prevDocumentId: null, nextDocumentId: null,
    } }));
    const declaration = body("teacher.declaration-third.get", "bound-declaration");
    const payload = { ...declaration.payload as object, assignmentId, documentId, principalId: work.studentId, revision: 3 };
    await page.route("**/api/v1/**/declaration-v3", r => r.fulfill({ json: role === "teacher" ? { ...declaration, payload } : {
      ...body("student.declaration-third.get", "success"), state: "bound", version: 1, submitted: true,
      currentRevision: 3, payload, declarationSha256: declaration.declarationSha256,
    } }));
    await page.goto(path);
    const summary = page.locator("summary").filter({ hasText: /^Priča rada$/ }).first();
    const story = summary.locator("..");
    await summary.tap();
    const opener = story.getByRole("button", { name: "Prikaži izjavu" });
    await opener.focus();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    if (role === "student") await page.keyboard.press("Enter");
    else await opener.tap();
    const answer = story.getByRole("status");
    await expect(answer).toContainText("nije korištena.");
    await expect(answer).toContainText("Broj prijenosa iz pomoćnika zabilježenih uz ovu izjavu je 0.");
    await expect(answer).toBeInViewport({ ratio: 1 });
    // The box can be in view while a floating control covers the word "nije".
    expect(await answer.evaluate(p => {
      const node = p.firstChild!;
      const range = document.createRange();
      range.selectNodeContents(node);
      const controls = Array.from(document.querySelectorAll('button[aria-label="Izgled"], button[aria-label="Na vrh stranice"]'),
        button => button.getBoundingClientRect());
      return Array.from(range.getClientRects()).some(r => controls.some(b =>
        b.width > 0 && b.height > 0 && r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom));
    })).toBe(false);
    const close = story.getByRole("button", { name: "Sakrij izjavu" });
    await expect(close).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).not.toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(close).toBeFocused();
  });
}
