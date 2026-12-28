// The Mentor tab: the voice notes and the progress portfolio are rows like "Plan dorade", and an empty or failed
// list of comments stays calm, in both themes, on a desktop and on a phone.
import { startWithEditorPanel } from "./open-editor-panel";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

type State = "prazno" | "komentari" | "greska";

async function open(page: Page, state: State, theme: "light" | "dark", width: number) {
  const server = generatedServer("puno");
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/v1/comments/list" && state === "prazno") return route.fulfill({ json: { comments: [] } });
    if (path === "/api/v1/comments/list" && state === "greska") return route.fulfill({ status: 503, json: {} });
    if (path.includes("/studio-exchange/")) return route.fulfill({ json: { items: [], candidates: [] } });
    const result = server.answer("student", req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await expect(page.locator(".ProseMirror")).toBeVisible();
  await setTheme(page, theme);
  if (width < 600) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
  else await page.locator("button[data-mentor-switch]").click();
  const tab = page.locator("[data-mentor-tab]:visible");
  await expect(tab).toBeVisible();
  return tab;
}

for (const width of [1440, 390]) for (const theme of ["dark", "light"] as const) for (const state of ["prazno", "komentari", "greska"] as const) {
  test(`${state}, ${width} px, ${theme}`, async ({ page }) => {
    const tab = await open(page, state, theme, width);
    if (state === "komentari") await expect(tab.locator("[data-cid]").first()).toBeVisible();
    else await expect(tab.getByText(state === "prazno" ? /Još nema komentara/u : /nije moguće učitati/u)).toBeVisible();

    const rows = tab.locator(".mentor-tab__row, [data-mentor-rows] > button");
    await expect(rows.filter({ hasText: /^Plan dorade/u })).toHaveCount(1);
    await expect(rows.filter({ hasText: /^Glasovne bilješke/u })).toHaveCount(1);
    const boxes = await rows.evaluateAll((all) => all.map((row) => {
      const box = row.getBoundingClientRect();
      const css = getComputedStyle(row);
      return { top: box.top, bottom: box.bottom, look: [box.left, box.width, box.height, css.color, css.font, css.borderTop].join() };
    }).sort((a, b) => a.top - b.top));
    expect(new Set(boxes.map((box) => box.look)).size).toBe(1);
    // The rows stand one under another and never cover each other.
    expect(boxes.slice(1).every((box, i) => box.top >= boxes[i]!.bottom - 0.5)).toBe(true);

    await expect(tab.locator(".mentor-tab__filters")).toHaveCount(state === "greska" ? 0 : 1);
    await expect(tab.locator(".mentor-tab__step")).toHaveCount(state === "komentari" ? 2 : 0);
    await expect(tab.getByRole("button", { name: "Pitaj mentora" })).toHaveCount(state === "greska" ? 0 : 1);
    // The row with "Pitaj mentora" stands at the lower edge: no comment shows under it.
    if (state === "komentari") expect(await tab.locator(".mentor-tab__foot").evaluate((foot) => {
      let scroller = foot.parentElement!;
      while (!/auto|scroll/u.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement!;
      return Math.round(scroller.getBoundingClientRect().bottom - foot.getBoundingClientRect().bottom);
    })).toBe(0);
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/${state}-${width}-${theme}.png`, animations: "disabled", caret: "hide" });
  });
}

for (const width of [1440, 390]) for (const theme of ["dark", "light"] as const) {
  test(`the progress portfolio opens from its row, ${width} px, ${theme}`, async ({ page }) => {
    const tab = await open(page, "prazno", theme, width);
    await tab.getByRole("button", { name: "Glasovne bilješke" }).click();
    const voice = page.getByRole("dialog", { name: "Glasovne bilješke" });
    await voice.getByRole("button", { name: "Zatvori" }).last().click();
    await expect(voice).toBeHidden();
    await page.locator("#right-tab-work:visible").click();
    const stop = page.getByRole("button", { name: "Označi dokle sam stao" }).locator("..");
    await stop.scrollIntoViewIfNeeded();
    // The buttons of "Dokle sam stao" stand apart, side by side or in two lines.
    expect(await stop.evaluate((group) => {
      const all = [...group.children].map((button) => button.getBoundingClientRect());
      return all.length > 1 && all.slice(1).every((box, i) => box.left - all[i]!.right >= 8 || box.top - all[i]!.bottom >= 8);
    })).toBe(true);
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/rad-${width}-${theme}.png`, animations: "disabled", caret: "hide" });
    await page.locator("#right-tab-comments:visible").click();
    const row = tab.getByRole("button", { name: /^Portfelj napretka/u });
    await row.scrollIntoViewIfNeeded();
    await row.click();
    await expect(page.getByRole("dialog", { name: "Portfelj napretka" })).toBeVisible();
  });
}
