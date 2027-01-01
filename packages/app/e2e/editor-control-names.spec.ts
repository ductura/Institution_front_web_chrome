// ED-STUD-KONTROLE-IMENA: every button and field of the editor has a name and a target of at least 24×24 px,
// 44×44 px for a finger. Invented VIZ work.
import { T1 } from "../test-fakes/viz-scenariji";
import { settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

async function openWork(page: Page) {
  const fake = generatedServer("prototip");
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const response = fake.answer("student", req.method(), new URL(req.url()).pathname, req.postData());
    if (response !== "hang") return route.fulfill(response);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await settle(page);
}

/** What is wrong with the controls on the screen now; the student's own text is not a control of the editor. */
const faults = (page: Page, min: number) => page.evaluate((min) => {
  const controls = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role="button"],[role="tab"],[role="switch"],[role="checkbox"],[role="radio"],[role="combobox"],[role="slider"],[role^="menuitem"]';
  const text = (ids: string) => ids.split(/\s+/u).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
  const nameOf = (el: HTMLElement) => [
    el.getAttribute("aria-label"), el.getAttribute("aria-labelledby") && text(el.getAttribute("aria-labelledby")!),
    ...[...((el as HTMLInputElement).labels ?? [])].map((l) => l.textContent), el.tagName === "SELECT" ? null : el.textContent,
    el.querySelector("img[alt]")?.getAttribute("alt"), el.getAttribute("title"), el.getAttribute("placeholder"),
  ].find((name) => typeof name === "string" && name.trim() !== "");
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(controls)) {
    if (el.closest("[hidden],[inert],.ProseMirror") || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    // A box or radio inside its label is hit by the whole label.
    const hit = el.matches("input[type=checkbox],input[type=radio]") ? el.closest("label") ?? el : el;
    const r = hit.getBoundingClientRect();
    const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2, y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
    const top = document.elementFromPoint(x, y);
    if (r.width <= 1 || r.height <= 1 || !top || !(hit.contains(top) || top.contains(hit))) continue;
    // WCAG 2.5.8: a link inside a sentence takes its size from the line.
    const inSentence = el.tagName === "A" && getComputedStyle(el).display === "inline";
    const small = !inSentence && (r.width < min - 0.5 || r.height < min - 0.5);
    const named = nameOf(el);
    if (!named || small) out.push(`${!named ? "bez imena " : ""}${small ? `${Math.round(r.width)}x${Math.round(r.height)} ` : ""}${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} "${String(named ?? el.outerHTML).trim().slice(0, 60)}"`);
  }
  return [...new Set(out)];
}, min);

for (const [width, height, touch] of [[1440, 900, false], [820, 1000, true], [400, 844, true]] as const) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    test(`every control is named and large enough (${width}px)`, async ({ page }) => {
      await openWork(page);
      expect(await faults(page, touch ? 44 : 24)).toEqual([]);
    });
  });
}
