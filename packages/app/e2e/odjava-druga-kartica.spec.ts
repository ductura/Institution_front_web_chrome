// A teacher signs out in one tab, or another person signs in there: the other tab of the same browser leaves the
// teacher's pages without a reload.
// The server is the VIZ "puno" scenario over the contract's vectors; every person, text and identifier is invented.
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { messagesHr as t } from "../../../locales/hr";
import { openAccountMenu } from "./rail-izbornik";
import { generatedServer } from "./viz/server";

const PAGE = "/aplikacija/nastavnik/radovi-uz-mentora";
const EARLIER = "b".repeat(64);

async function serve(page: Page, person: Record<string, string> = {}) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/v1/auth/logout") return req.isNavigationRequest() ? undefined : route.fulfill({ status: 303, headers: { location: "/" } });
    const result = server.answer("teacher", req.method(), path);
    if (result === "hang") return undefined;
    // The session's answer is the one that names the sign-in.
    if (typeof result.body === "string" && result.body.includes('"sessionTag"')) return route.fulfill({ ...result, body: JSON.stringify({ ...JSON.parse(result.body), ...person }) });
    return route.fulfill(result);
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

for (const { path, name } of [
  { path: "/aplikacija/nastavnik/moji-kolegiji", name: "the courses" },
  { path: "/aplikacija/nastavnik/zbirni-pregled", name: "the overview" },
  { path: "/aplikacija/nastavnik/kalendar", name: "the calendar" },
]) {
  test(`another person signing in takes ${name} off the earlier person's tab`, async ({ page, context }) => {
    await serve(page);
    await page.goto(path);
    const ended = page.getByText(t.liveView.connection.signedOut);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();

    // A new session of the same person leaves the page as it is.
    const again = await context.newPage();
    await serve(again, { sessionTag: "e".repeat(64) });
    await again.goto(path);
    await expect(again.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(ended).toHaveCount(0);

    const other = await context.newPage();
    await serve(other, { sessionTag: "f".repeat(64), journalScope: "9".repeat(64) });
    await other.goto(path);
    await expect(other.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(ended).toBeVisible();
    await expect(again.getByText(t.liveView.connection.signedOut)).toBeVisible();
    await expect(other.getByText(t.liveView.connection.signedOut)).toHaveCount(0);
  });
}
