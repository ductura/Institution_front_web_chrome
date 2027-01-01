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
  await expect(editor).toContainText("Teorijski okvir");
  await expect(page.locator("article[data-pages=a4]")).toBeVisible();
  await expect(page.locator("header[data-one-bar]")).toBeVisible();
  const step = page.locator("[data-rail-lead]");
  await expect(step).toBeVisible();
  await expect(page.locator('[data-status-count="holes"]')).toHaveAccessibleName(/^\d+ za provjeru, otvori Pregled/u);
  await settle(page);
  const counts = await page.evaluate(() => {
    const controls = 'button,a[href],input,select,textarea,summary,[role="button"],[role="tab"],[role="switch"],[role="checkbox"],[role="combobox"],[role="slider"]';
    const painted = (el: Element, r: DOMRect) => {
      const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
      const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
      if (right - left <= 1 || bottom - top <= 1 || el.closest("[hidden],[inert]")) return false;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      return el.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2));
    };
    const visible = [...document.querySelectorAll<HTMLElement>(controls)].filter(el =>
      !el.parentElement?.closest(controls) && painted(el, el.getBoundingClientRect()));
    // Count the message where the words are drawn, including outside controls. Skip the student's own text.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let reviewLabels = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!el || el.closest(".ProseMirror,script,style,noscript")) continue;
      for (const match of (node.nodeValue ?? "").matchAll(/za\s+provjeru/giu)) {
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        if ([...range.getClientRects()].some(r => painted(el, r))) reviewLabels++;
      }
    }
    return {
      total: visible.length,
      top: visible.filter(el => el.closest("header[data-one-bar]")).length,
      reviewLabels,
      right: visible.filter(el => el.closest('aside[aria-label="Bočni panel"]')).length,
      tools: visible.filter(el => el.closest("[data-student-tools]")).length,
    };
  });
  console.log("ED-STUD-MANJE-KONTROLA", JSON.stringify(counts));
  expect(counts.top).toBeGreaterThan(0);
  expect(counts.total).toBeGreaterThan(counts.top);
  // ED-STUD-MANJE-KONTROLA.b: the plan's starting point was 129 visible controls on this screen.
  expect(counts.total).toBeLessThan(129);
  expect(counts.reviewLabels).toBe(1);

  await expect(step).toContainText(/Otvori poglavlje „[^”]*Uvod” s prvom oznakom/u);
  await step.click();
  await expect(editor).toBeFocused();
  const intro = editor.locator("h1,h2,h3").filter({ hasText: "Uvod" });
  await expect(intro).toBeInViewport();
  expect(await intro.evaluate(el => el.contains(document.getSelection()?.anchorNode ?? null))).toBe(true);

  // What is not on the screen stays reachable through the one menu.
  await page.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Svi alati i naredbe", exact: true }).click();
  const list = page.getByRole("listbox", { name: "Svi alati", exact: true });
  for (const name of ["Navod", "Fusnota", "Tablica", "Slika", "Za provjeru", "Novo poglavlje", "Novi izvor", "Pronađi",
    "Komentar", "Izvoz rada", "Povijest rada", "Reprodukcija", "Prikaz", "Oznake", "Pomoć"]) {
    await expect(list.getByRole("option", { name: new RegExp(`^${name}`, "u") }).first()).toBeAttached();
  }
});
