// OC-54: on the submitted work the teacher marks a paragraph, saves a question about it and finds it in the
// preparation for the conversation. Every text and identifier is invented.
import { expect, test } from "./fixtures/test";
import { id, PASSAGE, submittedPath, teacherSubmitted } from "./fixtures/teacher-submitted";

const QUESTION = "Kako ste odabrali ovaj primjer?";

for (const width of [1440, 390]) {
  test(`OC-54: a marked paragraph becomes a question for the conversation (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await teacherSubmitted(page);
    const questions: Record<string, unknown>[] = [];
    await page.route("**/api/v1/works/*/interview", (route) => route.fulfill({
      json: { invitedAt: null, questions, explanations: [], appointment: null, heldOn: null } }));
    await page.route("**/api/v1/works/*/interview/questions", (route) => {
      const question = { ...route.request().postDataJSON(), id: id(700), createdAt: "2026-12-20T12:00:00.000Z", mine: true };
      questions.push(question);
      return route.fulfill({ status: 201, json: question });
    });
    // The default view of a submitted work, the one with "Studio" in its header.
    await page.goto(submittedPath.split("?")[0]!);

    const passage = page.getByText(PASSAGE).first();
    await passage.scrollIntoViewIfNeeded();
    const box = (await passage.boundingBox())!;
    await page.mouse.move(box.x + 2, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 8, { steps: 5 });
    await page.mouse.up();

    await page.getByRole("button", { name: "Dodaj u razgovor" }).click();
    await page.getByRole("textbox", { name: "Pitanje o ovom odlomku" }).fill(QUESTION);
    const save = page.getByRole("button", { name: "Spremi pitanje" });
    const cancel = page.locator("[data-add-to-interview]").getByRole("button", { name: "Odustani" });
    expect((await cancel.boundingBox())!.y).toBe((await save.boundingBox())!.y);
    await save.click();
    await expect(page.getByText("Dodano među pitanja za razgovor.")).toBeVisible();
    expect(questions).toEqual([expect.objectContaining({ paragraphRef: "2", questionText: QUESTION })]);

    await page.getByRole("link", { name: "Priprema razgovora" }).click();
    await expect(page.locator("main").getByText(QUESTION)).toBeVisible();
  });
}
