// A teacher signs out in one tab: the other tab of the same browser leaves the mentored works without a reload.
// The server is the VIZ "puno" scenario over the contract's vectors; every person, text and identifier is invented.
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { messagesHr as t } from "../../../locales/hr";
import { openAccountMenu } from "./rail-izbornik";
import { generatedServer } from "./viz/server";

const PAGE = "/aplikacija/nastavnik/radovi-uz-mentora";
const EARLIER = "b".repeat(64);

async function serve(page: Page) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/v1/auth/logout") return req.isNavigationRequest() ? undefined : route.fulfill({ status: 303, headers: { location: "/" } });
    const result = server.answer("teacher", req.method(), path);
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

test("a sign-out in another tab takes the mentored works off this one", async ({ page, context }) => {
  await serve(page);
  await page.goto(PAGE);
  await page.getByText("Etape, dogovori i poruke", { exact: true }).click();
  await expect(page.getByTestId("mentor-work-plan").first()).toBeVisible();

  const other = await context.newPage();
  await serve(other);
  await other.goto(PAGE);
  // An earlier person's record left in this browser ends with the same sign-out.
  await other.evaluate((tag) => localStorage.setItem("ductus-session-current", JSON.stringify({ tag, at: 1 })), EARLIER);
  await openAccountMenu(other);
  await other.getByRole("button", { name: "Odjava", exact: true }).click();
  await other.getByRole("dialog", { name: "Odjava", exact: true }).getByRole("button", { name: "Odjavi se", exact: true }).click();

  await expect(page.getByText(t.liveView.connection.signedOut)).toBeVisible();
  await expect(page.getByTestId("mentor-work-plan")).toHaveCount(0);
  const ended = await page.evaluate(() => JSON.parse(localStorage.getItem("ductus-session-ended") ?? "[]") as string[]);
  expect(ended).toHaveLength(2);
  expect(ended).toContain(EARLIER);
});
