// A teacher or a student signs out in one tab, or another person signs in there: the other tab of the same browser
// leaves that person's pages without a reload.
// The server is the VIZ "puno" scenario over the contract's vectors; every person, text and identifier is invented.
import type { BrowserContext } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { unsentHr } from "../src/host/shared/unsent/messages.hr";
import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { messagesHr as t } from "../../../locales/hr";
import { openAccountMenu } from "./rail-izbornik";
import { generatedServer } from "./viz/server";

const PAGE = "/aplikacija/nastavnik/radovi-uz-mentora";
const EARLIER = "b".repeat(64);

/** The one way on from an ended page: the sign-in, and from there back to the same page. */
const signInLink = (page: Page) => page.getByRole("main").getByRole("link", { name: t.liveView.signIn, exact: true });
const loginBackTo = (path: string) => `/api/v1/auth/login?returnTo=${encodeURIComponent(path)}`;

type Role = "teacher" | "student";

async function serve(page: Page, person: Record<string, string> = {}, role: Role = "teacher") {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/v1/auth/logout") return req.isNavigationRequest() ? undefined : route.fulfill({ status: 303, headers: { location: "/" } });
    const result = server.answer(role, req.method(), path);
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
  await expect(signInLink(page)).toHaveAttribute("href", loginBackTo(PAGE));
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

const ANA = { sessionTag: "a".repeat(64), journalScope: "1".repeat(64) };
const ANA_AGAIN = { ...ANA, sessionTag: "c".repeat(64) };
const IVO = { sessionTag: "f".repeat(64), journalScope: "9".repeat(64) };
const TEXT = "Usporedite dva ogledna izvora.";

async function opened(context: BrowserContext, person: Record<string, string>, path: string, role: Role = "teacher") {
  const page = await context.newPage();
  await serve(page, person, role);
  await page.goto(path);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
  return page;
}

test("the unsent assignment leaves with its person and comes back only to that person", async ({ context }) => {
  const path = "/aplikacija/nastavnik/zadatak/novi?kolegij=2c1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e01";
  const first = await opened(context, ANA, path);
  await first.getByRole("textbox", { name: "Naslov zadatka", exact: true }).fill("Ogledni esej");
  await first.getByRole("textbox", { name: "Opis zadatka", exact: true }).fill(TEXT);

  const other = await opened(context, IVO, path);
  await expect(first.getByText(unsentHr.kept)).toBeVisible();
  await expect(first.getByText(TEXT)).toHaveCount(0);
  const login = first.waitForRequest((req) => req.isNavigationRequest() && req.url().endsWith(loginBackTo(path)));
  await signInLink(first).press("Enter");
  await login;
  await expect(other.getByText(unsentHr.title)).toHaveCount(0);
  await expect(other.getByText(TEXT)).toHaveCount(0);
  await expect(other.getByRole("textbox", { name: "Naslov zadatka", exact: true })).toHaveValue("");

  const again = await opened(context, ANA_AGAIN, path);
  const offer = again.getByRole("region", { name: unsentHr.title });
  await expect(offer).toContainText(TEXT);
  await offer.getByRole("button", { name: unsentHr.restore }).press("Enter");
  await expect(again.getByRole("textbox", { name: "Naslov zadatka", exact: true })).toHaveValue("Ogledni esej");
  await expect(again.getByRole("textbox", { name: "Opis zadatka", exact: true })).toHaveValue(TEXT);
  await expect(offer).toHaveCount(0);
  expect(await again.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("ductura:teacher-exit:")))).toEqual([]);
});

test("an announcement in a closed window is kept with its course and only offered to copy", async ({ context }) => {
  const path = "/aplikacija/nastavnik/moji-kolegiji";
  const first = await opened(context, ANA, path);
  await first.getByRole("button", { name: "Nova objava" }).click();
  const dialog = first.getByRole("dialog", { name: "Nova objava" });
  await dialog.locator("textarea").fill(TEXT);
  await first.keyboard.press("Escape");
  await expect(first.getByRole("button", { name: "Nastavi objavu" })).toBeVisible();

  const other = await opened(context, IVO, path);
  await expect(first.getByText(unsentHr.kept)).toBeVisible();
  await expect(other.getByText(TEXT)).toHaveCount(0);

  const again = await opened(context, ANA_AGAIN, path);
  const offer = again.getByRole("region", { name: unsentHr.title });
  await expect(offer).toContainText(TEXT);
  await expect(offer.getByRole("button", { name: unsentHr.restore })).toHaveCount(0);
  await offer.getByRole("button", { name: unsentHr.remove }).click();
  await expect(offer).toHaveCount(0);
  await again.reload();
  await expect(again.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
  await expect(offer).toHaveCount(0);
});

for (const { path, name } of [
  { path: "/aplikacija/student/moji-zadaci", name: "the tasks" },
  { path: "/aplikacija/student/moji-radovi", name: "the works" },
]) {
  test(`another person signing in takes ${name} off the earlier student's tab`, async ({ context }) => {
    const first = await opened(context, ANA, path, "student");
    const again = await opened(context, ANA_AGAIN, path, "student");
    await expect(first.getByText(t.liveView.connection.signedOut)).toHaveCount(0);

    const other = await opened(context, IVO, path, "student");
    for (const page of [first, again]) {
      await expect(page.getByText(t.liveView.connection.signedOut)).toBeVisible();
      await expect(signInLink(page)).toHaveAttribute("href", loginBackTo(path));
    }
    await expect(other.getByText(t.liveView.connection.signedOut)).toHaveCount(0);
  });
}

test("a student's unsent text, its field closed, comes back only to that student", async ({ context }) => {
  const path = "/aplikacija/student/gradivo-za-kodiranje";
  const materials = async (page: Page) => {
    const row = { id: "00000000-0000-4000-8000-00000000d0c1", title: "Ogledni intervju", kind: "interview", createdOn: "2026-04-01", segmentCount: 0, locked: false };
    await page.route("**/api/v1/student/qual/materials", (route) => route.fulfill({ json: { materials: [{ ...row, charCount: 21 }] } }));
    await page.route(`**/api/v1/student/qual/materials/${row.id}`, (route) => route.fulfill({ json: { ...row, text: "Prvi sintetični redak." } }));
    await page.reload();
    await expect(page.getByRole("button", { name: "Novo gradivo" })).toBeVisible();
  };
  const first = await opened(context, ANA, path, "student");
  await materials(first);
  await first.getByRole("button", { name: "Novo gradivo" }).click();
  await first.getByRole("textbox", { name: "Tekst", exact: true }).fill(TEXT);
  await first.getByTestId("material").getByRole("button").click();
  await expect(first.getByRole("textbox", { name: "Tekst", exact: true })).toHaveCount(0);

  const other = await opened(context, IVO, path, "student");
  await expect(first.getByText(unsentHr.kept)).toBeVisible();
  await expect(first.getByText("Ogledni intervju")).toHaveCount(0);
  await expect(other.getByText(unsentHr.title)).toHaveCount(0);
  await expect(other.getByText(TEXT)).toHaveCount(0);

  const again = await opened(context, ANA_AGAIN, path, "student");
  await materials(again);
  const offer = again.getByRole("region", { name: unsentHr.title });
  await expect(offer).toContainText(TEXT);
  await again.getByRole("button", { name: "Novo gradivo" }).click();
  await offer.getByRole("button", { name: unsentHr.restore }).press("Enter");
  await expect(again.getByRole("textbox", { name: "Tekst", exact: true })).toHaveValue(TEXT);
  await expect(offer).toHaveCount(0);
  expect(await again.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("ductura:teacher-exit:")))).toEqual([]);
});

test("the practice journal leaves with its student and is never stored", async ({ context }) => {
  const path = "/aplikacija/student/dnevnik-prakse";
  const first = await opened(context, ANA, path, "student");
  await first.route("**/api/v1/practice/placements", (route) => route.fulfill({ json: { placements: [{
    placementId: "00000000-0000-4000-8000-00000000a101", mentorshipId: "00000000-0000-4000-8000-00000000a201",
    organisationName: "Organizacija A", startsOn: "2026-10-05", endsOn: "2026-12-30", entryCount: 2, signedThrough: null,
  }] } }));
  await first.reload();
  await first.getByRole("main").locator("textarea").first().fill(TEXT);

  await opened(context, IVO, path, "student");
  await expect(first.getByText(unsentHr.barred)).toBeVisible();
  await expect(first.getByText(TEXT)).toHaveCount(0);
  expect(await first.evaluate((text) => Object.values(localStorage).some((value) => String(value).includes(text)), TEXT)).toBe(false);
});
