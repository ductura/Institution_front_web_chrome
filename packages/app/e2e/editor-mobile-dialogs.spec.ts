// ED-POB-08: at 400 px every window of the editor fits without sideways scrolling and every target is at least 44 × 44 px.
// Invented VIZ work.
import { T1 } from "../test-fakes/viz-scenariji";
import { settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

test.use({ viewport: { width: 400, height: 844 }, hasTouch: true, isMobile: true });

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

/** What does not fit in the open windows: sideways scrolling, a window past the edge and a target under 44 px. */
const faults = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("dialog[open]")].flatMap((d) => {
  const name = (e: Element) => `${e.tagName.toLowerCase()}.${String(e.className).split(" ")[0]}`;
  const box = d.getBoundingClientRect();
  const out = [d, ...d.querySelectorAll<HTMLElement>("*")]
    .filter((e) => e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && /auto|scroll/u.test(getComputedStyle(e).overflowX))
    .map((e) => `scrolls sideways: ${name(e)}`);
  if (box.left < -1 || box.right > innerWidth + 1) out.push(`past the edge: ${name(d)}`);
  for (const el of d.querySelectorAll<HTMLElement>("button,a[href],input:not([type=hidden]),select,textarea,summary")) {
    const hit = el.matches("input[type=checkbox],input[type=radio]") ? el.closest("label") ?? el : el;
    const r = hit.getBoundingClientRect();
    if (!el.checkVisibility() || r.width <= 1 || (el.tagName === "A" && getComputedStyle(el).display === "inline")) continue;
    if (r.width < 43.5 || r.height < 43.5) out.push(`${Math.round(r.width)}x${Math.round(r.height)} ${name(el)}`);
  }
  return out;
}));

// One command for each kind of window: the shared frame, the formula, the colours, a file, a list with rows.
for (const command of ["Navod", "Formula", "Marker", "Uvezi Word ili tekst", "Redoslijed poglavlja", "Popis pojava i zamjena",
  "Uskladi literaturu", "Vlastite fraze", "Prikaz i čitanje"]) {
  test(`400 px: the window of "${command}" fits`, async ({ page }) => {
    await openWork(page);
    await page.getByRole("button", { name: "Svi alati i naredbe" }).click();
    await page.getByRole("option", { name: command, exact: true }).click();
    // A phone shows what the command does first, with the button that does it.
    await page.locator("dialog[open] button:visible").last().click();
    await expect(page.getByRole("button", { name: /Svi alati$/u })).toBeHidden();
    await expect(page.locator("dialog[open]").last()).toBeVisible();
    await settle(page);
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/d-${command.split(" ")[0]}.png` });
    expect(await faults(page)).toEqual([]);
  });
}
