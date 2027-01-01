import { axe } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { submitted, submittedWork } from "./fixtures/submitted-work";
import { rubricMarksHr, workGradeHr } from "../src/host/teacher/work/rubric/messages.hr";

// OC-89: the first press of Alt+K or Alt+G opens the closed fold of tools and puts the keyboard in the card.
// Invented work and people only.
const work = "**/api/v1/teacher/works/" + submitted.documentId;
const criterion = { id: "tema", title: "Tema rada", levels: [1, 2, 3].map((n) => ({ label: `Razina ${n}`, descriptor: `Ogledni opis ${n}.` })) };

for (const [key, heading] of [["Alt+k", rubricMarksHr.heading], ["Alt+g", workGradeHr.heading]] as const) {
  test(`prvi pritisak ${key} stavlja fokus na karticu „${heading}”`, async ({ page }, info) => {
    await submittedWork(page);
    await page.route(`**/api/v1/teacher/assignments/${submitted.assignmentId}/rubric`, (route) => route.fulfill({ json: { version: 3, criteria: [criterion] } }));
    await page.route(work + "/rubric", (route) => route.fulfill({ json: { rubricVersion: 3, marks: [{ criterionId: "tema", level: null, note: null }] } }));
    await page.route(work + "/rubric-publication/definition", (route) => route.fulfill({ status: 404, json: { code: "not_found" } }));
    await page.route(work + "/grade", (route) => route.fulfill({ json: { official: false, current: null, shown: null, history: [] } }));

    await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
    // Both cards stand in a closed tab of the rail until a shortcut opens it, so they are waited for in the DOM.
    for (const name of [rubricMarksHr.heading, workGradeHr.heading]) {
      await page.locator(`section[aria-label="${name}"] input`).first().waitFor({ state: "attached" });
    }
    await page.keyboard.press(key);
    const card = page.getByRole("region", { name: heading });
    await expect(card).toBeFocused();
    await page.keyboard.press("Tab");
    expect(await card.evaluate((node) => node.contains(document.activeElement) && node !== document.activeElement)).toBe(true);
    await axe(page, info, "oc-89-precac");
  });
}
