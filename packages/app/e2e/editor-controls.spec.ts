// ED-STUD-MANJE-KONTROLA: count the actual viewport, including the side panels.
// Only totals from the invented VIZ work are logged. No student text or field values.
import { T1 } from "../test-fakes/viz-scenariji";
import { settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

test("student controls in the initial 1440 px workspace", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = generatedServer("prototip");
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const response = fake.answer("student", req.method(), new URL(req.url()).pathname, req.postData());
    if (response !== "hang") return route.fulfill(response);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(page.locator("header[data-one-bar]")).toBeVisible();
  await settle(page);
  const counts = await page.evaluate(() => {
    const controls = 'button,a[href],input,select,textarea,summary,[role="button"],[role="tab"],[role="switch"],[role="checkbox"],[role="combobox"],[role="slider"]';
    const visible = [...document.querySelectorAll<HTMLElement>(controls)].filter((el) => {
      if (el.closest("[hidden],[inert]") || el.parentElement?.closest(controls)) return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
      const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
      return el.contains(document.elementFromPoint(x, y));
    });
    return {
      total: visible.length,
      top: visible.filter(el => el.closest("header[data-one-bar]")).length,
      reviewLabels: visible.filter(el => /Za provjeru/iu.test(el.innerText)).length,
    };
  });
  console.log("ED-STUD-MANJE-KONTROLA", JSON.stringify(counts));
  expect(counts.top).toBeGreaterThan(0);
  expect(counts.total).toBeGreaterThan(counts.top);
});
