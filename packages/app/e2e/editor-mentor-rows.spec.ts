// The Mentor tab: the voice notes and the progress portfolio are rows like "Plan dorade", and an empty or failed
// list of comments keeps the same middle, in both themes, on a desktop and on a phone.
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

    const rows = tab.locator(".mentor-tab__row");
    await expect(rows).toHaveText([/^Plan dorade/u, /^Glasovne bilješke/u, /^Portfelj napretka/u]);
    const boxes = await rows.evaluateAll((all) => all.map((row) => {
      const box = row.getBoundingClientRect();
      const css = getComputedStyle(row);
      return { top: box.top, bottom: box.bottom, look: [box.left, box.width, box.height, css.color, css.font, css.borderTop].join() };
    }));
    expect(new Set(boxes.map((box) => box.look)).size).toBe(1);
    // One line between two neighbours, not two and no gap.
    expect(boxes[1]!.top).toBeCloseTo(boxes[0]!.bottom - 1, 0);
    expect(boxes[2]!.top).toBeCloseTo(boxes[1]!.bottom - 1, 0);

    await expect(tab.locator(".mentor-tab__filters")).toHaveCount(state === "greska" ? 0 : 1);
    await expect(tab.locator(".mentor-tab__step")).toHaveCount(state === "komentari" ? 2 : 0);
    await expect(tab.getByRole("button", { name: "Pitaj mentora" })).toHaveCount(state === "greska" ? 0 : 1);
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/${state}-${width}-${theme}.png`, animations: "disabled", caret: "hide" });
  });
}

test("the rows open their windows", async ({ page }) => {
  const tab = await open(page, "prazno", "dark", 1440);
  for (const name of ["Glasovne bilješke", "Portfelj napretka"]) {
    await tab.getByRole("button", { name }).click();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Zatvori" }).first().click();
    await expect(dialog).toBeHidden();
  }
});
