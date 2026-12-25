// The editor's own sheets (shell/ogl-base.css, prototype-look.css) hold only under <html data-editor-look>. The student's submitted work
// opens at the editor's address, and one build puts every page's CSS together, so this reads the built pages: outside the editor no
// element may match a rule of the editor's look, also after a walk from the editor to another page without a reload.
import { expect, test, type Page } from "./fixtures/test";
import { longWork, openInEditor } from "./fixtures/long-work";
import { submittedPath, teacherSubmitted } from "./fixtures/teacher-submitted";
import { FIKSNI_DATUM, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

/** The selectors of the editor's look that take an element of this page; the page brings the rules or not, as built. */
const editorRules = (page: Page) => page.evaluate(() => {
  const found = new Set<string>();
  const walk = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        // `:not([data-editor-look])` is for the other pages.
        if (/[^(]\[data-editor-look/.test(rule.selectorText)) {
          // States and pseudo-elements stand for the element they belong to.
          const plain = rule.selectorText.replace(/::[\w-]+(\([^)]*\))?/g, "").replace(/:(hover|active|focus-visible|focus-within|focus)\b/g, ":not(#none)");
          if (document.querySelector(plain)) found.add(rule.selectorText);
        }
      } else if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules);
  return [...found];
});

const shot = async (page: Page, name: string) => {
  if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/${name}.png`, animations: "disabled", caret: "hide" });
};

for (const width of [1440, 390]) {
  test(`the student's submitted work takes nothing from the editor's look, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    const server = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const answer = server.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
      return answer === "hang" ? undefined : route.fulfill(answer);
    });
    await page.goto(`/aplikacija/student/radni-prostor/${T3}`);
    await expect(page.locator("[data-predani-rad]")).toBeVisible();
    await shot(page, `predani-${width}`);
    expect(await editorRules(page)).toEqual([]);

    // The window "Uz predaju" is the editor's sheet: its frame, its head that stays while the text moves, and the page behind it unmoved.
    const behind = () => page.locator("[data-predani-rad]").evaluate((work) => [...work.querySelectorAll("*")].map((part) => {
      const box = part.getBoundingClientRect();
      return [box.x, box.y, box.width, box.height].map(Math.round).join();
    }).join(" "));
    const before = await behind();
    await page.locator("#mast").getByRole("button", { name: "Ductura, izbornik" }).click();
    await page.getByRole("button", { name: /^Uz predaju/u }).click();
    const sheet = page.getByRole("dialog", { name: "Uz predaju" });
    await expect(sheet).toBeVisible();
    await shot(page, `uz-predaju-${width}`);
    // 690 px; on a phone from edge to edge.
    await expect.poll(() => sheet.evaluate((box) => Math.round(box.getBoundingClientRect().width))).toBe(width === 1440 ? 690 : 390);
    const close = sheet.getByRole("button", { name: "Zatvori", exact: true }).first();
    const at = (await close.boundingBox())!.y;
    await sheet.locator(":scope > div").evaluate((body) => {
      const long = document.createElement("div");
      long.style.height = "3000px";
      body.append(long);
      body.scrollTop = 1500;
      body.parentElement!.scrollTop = 1500;
    });
    expect(await sheet.locator(":scope > div").evaluate((body) => body.scrollTop)).toBe(1500);
    await expect(close).toBeInViewport();
    expect(at).toBeGreaterThan(0);
    await close.click();
    await expect(sheet).toBeHidden();
    expect(await editorRules(page)).toEqual([]);
    expect(await behind()).toBe(before);
  });
}

test("the teacher's submitted work takes nothing from it", async ({ page }) => {
  await teacherSubmitted(page);
  await page.goto(submittedPath);
  await expect(page.locator("[data-predani-rad]")).toBeVisible();
  await shot(page, "nastavnik");
  expect(await editorRules(page)).toEqual([]);
});

test("sign-in takes nothing from it", async ({ page }) => {
  // Nobody is signed in: without this answer the page may still move on.
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto("/aplikacija/prijava");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dobro došli");
  await shot(page, "prijava");
  expect(await editorRules(page)).toEqual([]);
});

test("the editor keeps its look, and leaving it leaves none behind", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const work = await longWork();
  await openInEditor(page, work.document);
  await shot(page, "editor");
  expect((await editorRules(page)).length).toBeGreaterThan(20);
  // The app's own router: no new HTML, so only the page itself can take its mark off.
  await page.evaluate(() => (window as unknown as { next: { router: { push(to: string): void } } }).next.router.push("/student/moji-radovi"));
  await expect(page).toHaveURL(/\/student\/moji-radovi/);
  await expect(page.locator(".ProseMirror")).toHaveCount(0);
  await expect.poll(() => editorRules(page)).toEqual([]);
});

test("back from a submitted work the editor is never drawn without its look", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openInEditor(page, (await longWork()).document);
  await page.evaluate((to) => (window as unknown as { next: { router: { push(to: string): void } } }).next.router.push(to), `/student/radni-prostor/${T3}`);
  await expect(page.locator("[data-predani-rad]")).toBeVisible();
  expect(await editorRules(page)).toEqual([]);
  // Every frame that has the editor's page, from its opening card on, is asked for the mark.
  await page.evaluate(() => {
    const seen = { bare: 0, drawn: 0 };
    Object.assign(window, { seen });
    const frame = () => {
      if (!document.querySelector("[data-predani-rad]") && document.querySelector("[data-work-experience]")) {
        seen.drawn += 1;
        if (!document.documentElement.hasAttribute("data-editor-look")) seen.bare += 1;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await page.goBack();
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const seen = await page.evaluate(() => (window as unknown as { seen: { bare: number; drawn: number } }).seen);
  expect(seen.drawn).toBeGreaterThan(0);
  expect(seen.bare).toBe(0);
});
