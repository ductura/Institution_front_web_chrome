// The sheet of the replay has the page the work is exported on (work.page-shape.get), and it is the same for the student and
// the teacher. The page here is not the usual one, so a reader who keeps the usual sheet fails.
import type { Page } from "@playwright/test";

import { longWork } from "./fixtures/long-work";
import { serveReplay, type ReplayRole } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

test.setTimeout(60_000);

const SHAPE = {
  font: "Arial", size: 14, spacing: 2, margins: { top: 3, right: 2, bottom: 3, left: 4 },
  numberStart: "all", numberPosition: "right", romanFront: false,
};

/** The sheet as it is drawn, in millimetres of an A4 page and thousandths of its width. The line is the spacing times 1.15, the type's own line, as in Word. */
async function sheetOf(page: Page) {
  const sheet = page.locator("[data-rp-window] article").first();
  await expect(sheet).toContainText("Završni ogledni odlomak");
  return sheet.evaluate((el) => {
    const mm = (value: string) => Math.round((parseFloat(value) / el.clientWidth) * 210);
    const style = getComputedStyle(el);
    const text = getComputedStyle(el.querySelector("p[data-node-id]")!);
    return {
      left: mm(style.paddingLeft), right: mm(style.paddingRight),
      font: text.fontFamily, size: Math.round((parseFloat(text.fontSize) / el.clientWidth) * 1000),
      line: Math.round((parseFloat(text.lineHeight) / parseFloat(text.fontSize)) * 100) / 100,
      pages: el.querySelectorAll(".ductura-page-gap:not([data-end])").length,
    };
  });
}

async function open(page: Page, role: ReplayRole, answer: { status?: number; json: unknown }) {
  const { path } = await serveReplay(page, role, (await longWork()).replay);
  const asked: string[] = [];
  await page.route("**/api/v1/works/*/page-shape*", (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill(answer);
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(path + "?promjena=1");
  await page.locator("[data-rp-window]").getByLabel("Položaj u zapisu").press("End");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return asked;
}

test("the student and the teacher see the same page of the faculty's rules", async ({ page, context }) => {
  const asked = await open(page, "student", { json: { page: SHAPE } });
  await expect.poll(async () => (await sheetOf(page)).left).toBe(40);
  const student = await sheetOf(page);
  expect(student).toMatchObject({ left: 40, right: 20, line: 2.3 });
  expect(student.font).toContain("Arial");
  expect(asked).toEqual([""]);

  const other = await context.newPage();
  const otherAsked = await open(other, "teacher", { json: { page: SHAPE } });
  await expect.poll(async () => (await sheetOf(other)).left).toBe(40);
  await expect.poll(() => sheetOf(other)).toEqual(student);
  expect(otherAsked).toEqual([""]);
});

for (const [name, answer] of [
  ["without faculty rules", { json: { page: null } }],
  ["when the page cannot be read", { status: 503, json: { error: "unavailable" } }],
] as const) {
  test(`the teacher sees the usual page ${name}`, async ({ page }) => {
    const asked = await open(page, "teacher", answer);
    await expect.poll(() => asked.length).toBe(1);
    await expect(page.getByText("Oblik lista nije dostupan.", { exact: false })).toHaveCount("status" in answer ? 1 : 0);
    expect(await sheetOf(page)).toMatchObject({ left: 25, right: 25, line: 1.73 });
  });
}
