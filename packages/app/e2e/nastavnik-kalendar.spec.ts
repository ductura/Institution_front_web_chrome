// NF-N-KAL-WEB: the teacher's calendar, by week and as a list, filtered by course and kind, on the VIZ "puno"
// server with the calendar's own answer faked per test. axe finds nothing at 390 and 1280 px in both themes.
// Every person, course, text and identifier is invented.
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const C1 = "00000000-0000-4000-8000-0000000000c1";
const C2 = "00000000-0000-4000-8000-0000000000c2";
const item = (over: Record<string, unknown>) => ({
  kind: "assignment_due", at: "2026-12-10T22:59:00.000Z", day: "2026-12-10", title: "Ogledni zadatak", label: null, state: null,
  assignmentId: T1, courseId: C1, courseName: "Ogledni seminar", mentorshipId: null, ...over,
});
const ITEMS = [
  item({}),
  item({ kind: "consultation", title: "Ogledne konzultacije", courseId: C2, courseName: "Ekologija grada", at: "2026-12-09T09:00:00.000Z", day: "2026-12-09" }),
  item({ kind: "extension", title: "Ogledno produljenje", state: "requested", at: "2026-12-11T10:00:00.000Z", day: "2026-12-11" }),
];

async function teacher(page: Page, calendar: { status: number; body: unknown } | ((from: string) => { status: number; body: unknown }), seen: string[] = []) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === "GET" && url.pathname.endsWith("/teacher/deadline-calendar")) {
      seen.push(`${url.searchParams.get("from")}..${url.searchParams.get("to")}`);
      const answer = typeof calendar === "function" ? calendar(url.searchParams.get("from") ?? "") : calendar;
      return route.fulfill({ status: answer.status, json: answer.body });
    }
    const result = server.answer("teacher", req.method(), url.pathname, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
}
const main = (page: Page) => page.locator("main");

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`the calendar lists the week's items by day, with links (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await teacher(page, { status: 200, body: { items: ITEMS } });
      await page.goto("/aplikacija/nastavnik/kalendar");
      await setTheme(page, theme);
      await expect(main(page).getByRole("heading", { name: "Kalendar", level: 1 })).toBeVisible();
      const link = main(page).getByRole("link", { name: "Otvori: Ogledni zadatak" });
      await expect(link).toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${T1}/predaje`);
      await expect(main(page).getByRole("link", { name: "Otvori: Ogledno produljenje" })).toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${T1}/produljenje`);
      await axe(page, info, `kalendar-${width}-${theme}`);
    });
  }
}

test("the filters narrow the list by keyboard, and the list view and the next period read again", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const seen: string[] = [];
  await teacher(page, { status: 200, body: { items: ITEMS } }, seen);
  await page.goto("/aplikacija/nastavnik/kalendar");
  await expect(main(page).getByRole("link", { name: /^Otvori: / })).toHaveCount(3);
  await main(page).getByLabel("Kolegij").selectOption({ label: "Ekologija grada" });
  await expect(main(page).getByRole("link", { name: /^Otvori: / })).toHaveCount(1);
  await main(page).getByLabel("Vrsta").selectOption({ label: "Produljenje roka" });
  await expect(main(page).getByText("Nijedna stavka ne odgovara odabranim filtrima.")).toBeVisible();
  await axe(page, info, "kalendar-prazan-filtar");
  await main(page).getByLabel("Kolegij").selectOption({ label: "Svi kolegiji" });
  await main(page).getByLabel("Vrsta").selectOption({ label: "Sve vrste" });
  const list = main(page).getByRole("button", { name: "Popis" });
  await list.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => seen.at(-1)).toBe("2026-11-02..2026-12-27");
  const next = main(page).getByRole("button", { name: "Sljedeće razdoblje" });
  await next.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => seen.at(-1)).toBe("2026-12-28..2027-02-21");
});

test("an empty period and a failed read are different pages; the failed read asks again", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Keep the failure stable through a remount until the user actually retries.
  let unavailable = true;
  await teacher(page, () => (unavailable ? { status: 503, body: { error: "unavailable" } } : { status: 200, body: { items: [] } }));
  await page.goto("/aplikacija/nastavnik/kalendar");
  await expect(main(page).getByText("Kalendar trenutačno nije dostupan.")).toBeVisible();
  await expect(main(page).getByText("U ovom razdoblju nema stavki.")).toHaveCount(0);
  await axe(page, info, "kalendar-greska");
  unavailable = false;
  await main(page).getByRole("button", { name: "Pokušaj ponovno" }).click();
  await expect(main(page).getByText("U ovom razdoblju nema stavki.")).toBeVisible();
  // The weekly empty message fades in. Measure contrast at its final opacity.
  await settle(page);
  await expect(main(page).getByText("U ovom razdoblju nema stavki.")).toHaveCSS("opacity", "1");
  await axe(page, info, "kalendar-prazno");
});

test("the calendar is an item of the teacher's navigation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await teacher(page, { status: 200, body: { items: [] } });
  await page.goto("/aplikacija/nastavnik/moji-kolegiji");
  await expect(page.getByRole("link", { name: "Kalendar", exact: true }).first()).toHaveAttribute("href", "/aplikacija/nastavnik/kalendar");
});

test("clear both calendar filters on a phone without changing period or rereading", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const seen: string[] = [];
  await teacher(page, { status: 200, body: { items: ITEMS } }, seen);
  await page.goto("/aplikacija/nastavnik/kalendar");
  const calendar = main(page);
  const course = calendar.getByLabel("Kolegij", { exact: true });
  const kind = calendar.getByLabel("Vrsta", { exact: true });
  await course.selectOption({ label: "Ekologija grada" });
  await kind.selectOption({ label: "Produljenje roka" });
  const before = seen.length;
  await calendar.getByRole("button", { name: "Poništi filtre" }).click();
  await expect(course).toBeFocused();
  await expect(course).toHaveValue("");
  await expect(kind).toHaveValue("");
  await expect(calendar.getByRole("link", { name: /^Otvori: / })).toHaveCount(3);
  expect(seen).toHaveLength(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
