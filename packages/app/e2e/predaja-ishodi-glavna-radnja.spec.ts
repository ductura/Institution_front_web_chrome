// EF-207: an outcome of the submission on step 4 has one main action, drawn as the filled one. The server is the VIZ
// "puno" scenario; the answers of the submission are invented.
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

async function student(page: Page, status: number, body: object) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "POST" && path === "/api/v1/submission/v4") return route.fulfill({ status, json: body });
    if (req.method() === "GET" && path.endsWith("/submission")) return route.fulfill({ status: 503, json: { status: "unavailable" } });
    const result = server.answer("student", req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

const OUTCOMES = [
  { name: "nepoznato", status: 503, body: { status: "unavailable", stage: "signing" }, role: "button", action: "Provjeri stanje predaje" },
  { name: "nije-otvoreno", status: 409, body: { status: "not_open" }, role: "button", action: "Natrag" },
] as const;

for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) for (const { name, status, body, role, action } of OUTCOMES) {
  test(`the outcome "${name}" has one main action (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await student(page, status, body);
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
    const main = page.locator("main");
    await main.getByRole("button", { name: "Predaj rad", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Predati rad?" });
    await dialog.getByRole("button", { name: "Predaj rad", exact: true }).click();
    // The dialog has its own "Natrag" and closes only when the answer is in.
    await expect(dialog).toBeHidden();
    await expect(main.getByRole(role, { name: action, exact: true })).toHaveAttribute("data-tone", "primary");
    await expect(main.locator("[data-tone=primary]")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `ishod-${name}-${width}-${theme}`);
      if (process.env.SNIMKE_ISHODI) await page.screenshot({ path: `${process.env.SNIMKE_ISHODI}/${name}-${width}-${theme}.png` });
    }
  });
}
