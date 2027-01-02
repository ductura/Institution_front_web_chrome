// NF-7 OA-3, OA-6, OA-7 over a fake institution server (page.route); invented data only.
// NF-O-STRANICE-PRAVA: the pages are the administrator's, under /ustanova; the operator is not linked to them.
// OA-3 "Dnevnik radnji" and OA-7 "Prijave problema" read institution.admin-actions-second.page.get and
// support.problem-reports.get (and set a report's state) through the shared client: loading, empty,
// error and "no authority" are all shown. OA-6: the export requests show
// their state in words, and a second request for the same student is refused (on the page and on 409).
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { expect, test, type Page, type Route } from "./fixtures/test";
import { me } from "./fixtures/me";
import { expectSpacedPager, measuredGap } from "./fixtures/pager";

// The operator and the application's administrator are no roles of the institution: the session carries each as a field of its own (SRV #1865).
const ME = (accounts: string[]) => me({
  roles: accounts.filter((account) => account !== "operator" && account !== "app_admin"),
  ...(accounts.includes("operator") ? { operator: true } : {}),
  ...(accounts.includes("app_admin") ? { appAdmin: true } : {}),
  displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" },
});
const WARNING = "Za ovog studenta već postoji otvoren zahtjev za izvoz. Novi zahtjev nije zabilježen.";
const STUDENT = "0b6d6f1e-3c1a-4f7e-9a51-2f4a7d3c9e10";
const EXPORTS = {
  exports: [
    { exportId: "11111111-1111-4111-8111-111111111111", state: "requested", requestedAt: "2026-11-20T09:00:00.000Z", expiresAt: null },
    { exportId: "22222222-2222-4222-8222-222222222222", state: "approved", requestedAt: "2026-11-14T09:00:00.000Z", expiresAt: null },
    { exportId: "33333333-3333-4333-8333-333333333333", state: "downloaded", requestedAt: "2026-11-10T09:00:00.000Z", expiresAt: "2026-11-17T09:00:00.000Z" },
    { exportId: "44444444-4444-4444-8444-444444444444", state: "expired", requestedAt: "2026-10-28T09:00:00.000Z", expiresAt: "2026-11-04T09:00:00.000Z" },
  ],
};

const SHELL = ["/api/v1/notifications", "/api/v1/notifications/questionnaires", "/api/v1/notifications/mentorship-opened", "/api/v1/notifications/muted-kinds", "/api/v1/profile/interface-locale"];

/** The session of `roles`; every other /api/v1 call is counted, so a page that must read nothing can be checked. */
async function fakeServer(page: Page, roles: string[]) {
  const seen: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: ME(roles) });
    // The shell's own reads (notifications, interface language) are not the page's.
    if (SHELL.some((path) => url.pathname.endsWith(path))) return route.fulfill({ status: 404, json: { error: "not_found" } });
    seen.push(`${route.request().method()} ${url.pathname}`);
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return seen;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

const LOG = "/api/v1/institution/admin-actions-v2/page";
const OPERATOR_LOG = "/api/v1/institution/operator-actions-v2";
const REPORTS = "/api/v1/problem-reports";
type LogEntry = { at: string; actorRole: string; action: string; subjectRole: string | null; outcome: string; actorName: string | null };
const ACTIONS: LogEntry[] = [
  { at: "2026-11-20T09:00:00.000Z", actorRole: "institution_admin", action: "rule_published", subjectRole: null, outcome: "completed", actorName: null },
  { at: "2026-11-22T10:30:00.000Z", actorRole: "operator", action: "role_confirmed", subjectRole: "teacher", outcome: "completed", actorName: null },
];
const report = (n: number, over: Record<string, unknown> = {}) => ({
  reference: `PR-00000000A${n}`, category: "technical", routedTo: "network_engineer", courseId: null, description: `Ogledni opis prijave ${n}`,
  route: "/student", appVersion: "1.2.3", browser: { family: "chromium", major: 130 }, syncState: null,
  createdAt: `2026-11-2${n}T09:00:00.000Z`, status: "received", statusChangedAt: null, statusChangedByRole: null, statusChangedByMe: false, ...over,
});

/** Answers one path with `status` and `json`; the fake server counts every other call. */
async function answer(page: Page, path: string, status: number, json: unknown) {
  await page.route(`**${path}`, (route) => route.fulfill({ status, json }));
}

const plain = (text: string) => text.replace(/đ/g, "d").replace(/Đ/g, "D").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** The server's part of the log: filters the whole log, newest first, 50 to a page, 404 past the last. */
function logPage(route: Route, entries: readonly LogEntry[]) {
  const { action, actorRole, actorName, page = "1" } = Object.fromEntries(new URL(route.request().url()).searchParams);
  if (actorName !== undefined && actorName.length < 2) return route.fulfill({ status: 422, json: { error: "invalid_input" } });
  const matching = [...entries].sort((a, b) => b.at.localeCompare(a.at)).filter((e) =>
    (action === undefined || e.action === action) && (actorRole === undefined || e.actorRole === actorRole) &&
    (actorName === undefined || (e.actorName !== null && plain(e.actorName).includes(plain(actorName)))));
  const start = (Number(page) - 1) * 50;
  if (start > 0 && start >= matching.length) return route.fulfill({ status: 404, json: { error: "not_found" } });
  return route.fulfill({ json: { entries: matching.slice(start, start + 50), page: Number(page), pageSize: 50, total: matching.length } });
}
const isLog = (url: URL) => url.pathname === LOG;
/** Serves the log and returns the query of every read of it. */
async function serveLog(page: Page, entries: readonly LogEntry[]) {
  const asked: string[] = [];
  await page.route(isLog, (route) => { asked.push(new URL(route.request().url()).search); return logPage(route, entries); });
  return asked;
}

const NAV = "Glavna navigacija";
/** NF-O-STRANICE-PRAVA: the faculty's pages that left /operater for the administrator's shell. */
const MOVED = [
  { old: "/operater/dnevnik-radnji", now: "/ustanova/dnevnik-radnji", label: "Dnevnik radnji" },
  { old: "/operater/prijave-problema", now: "/ustanova/prijave-problema", label: "Prijave problema" },
  { old: "/operater/znak-ustanove", now: "/ustanova/znak-ustanove", label: "Znak ustanove" },
] as const;

for (const width of [390, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`OA-3, OA-7: the administrator reads both pages from its own navigation (${width} px, ${colorScheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await fakeServer(page, ["institution_admin"]);
      await serveLog(page, ACTIONS);
      await answer(page, REPORTS, 200, { truncated: false, reports: [report(1, { category: "account", routedTo: "institution_admin" }), report(2, { status: "resolved" })] });
      await page.goto("/aplikacija/ustanova/dnevnik-radnji");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dnevnik radnji");
      const log = page.getByRole("group", { name: "Radnje administratora, referade i operatera" });
      await expect(log.getByRole("listitem")).toHaveCount(2);
      await expect(log.getByRole("listitem").first()).toContainText("Uloga potvrđena");
      await setTheme(page, colorScheme);
      expect(await serious(page)).toEqual([]);

      // The three pages sit in the rail's "Ostalo", which is open on one of them; none leads to its old /operater address.
      if (width < 800) {
        const dock = page.getByRole("navigation", { name: "Administratorska navigacija" });
        await dock.getByRole("button", { name: "Profil", exact: true }).click();
        await page.getByRole("button", { name: "Sve stranice", exact: true }).click();
      }
      const nav = page.getByRole("navigation", { name: NAV });
      for (const { label, now } of MOVED) await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", `/aplikacija${now}`);
      for (const { old } of MOVED) await expect(nav.locator(`a[href$="${old}"]`)).toHaveCount(0);
      // The operator's places the server admits the administrator to follow in its "Ostalo", and no other one.
      const operatorPlaces = ["sigurnosni-kljuc", "stanje-sustava", "infrastruktura", "aktivne-sesije", "alati", "postavke", "upute"];
      for (const place of operatorPlaces) await expect(nav.locator(`a[href$="/operater/${place}"]`)).toHaveCount(1);
      await expect(nav.locator('a[href*="/operater/"]')).toHaveCount(operatorPlaces.length);
      // ARH-E8 (D-199): the operator's actions on the administrator's own institution have a page of its own.
      await expect(nav.getByRole("link", { name: "Radnje operatera", exact: true })).toHaveAttribute("href", "/aplikacija/ustanova/radnje-operatera");
      await expect(nav.getByRole("link", { name: "Postavke", exact: true })).toHaveAttribute("href", "/aplikacija/operater/postavke");
      await nav.getByRole("link", { name: "Prijave problema", exact: true }).click();
      await expect(page).toHaveURL(/\/aplikacija\/ustanova\/prijave-problema$/);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Prijave problema");
      const reports = page.getByRole("listitem").filter({ hasText: /^Prijava br\. \d+/ });
      // A click can miss while the menu is still unfolding, or land before the page has hydrated (seen under load).
      // Try again until the flat list stands; the trigger is a toggle, so an open menu is not clicked shut.
      const grouping = page.getByRole("button", { name: /^Grupiranje:/ });
      await expect(async () => {
        if ((await grouping.getAttribute("aria-expanded")) !== "true") await grouping.click();
        await page.getByRole("button", { name: "Bez grupiranja", exact: true }).click({ timeout: 2000 });
        await expect(reports).toHaveCount(2, { timeout: 2000 });
      }).toPass({ timeout: 15_000 });
      await expect(page.getByRole("listitem").filter({ hasText: /^Prijava br\. 1\b/ })).toContainText("Ogledni opis prijave 2");
      await page.getByText("Tko rješava koju prijavu", { exact: true }).click();
      const routing = page.getByRole("table", { name: "Usmjeravanje prijava po kategoriji" });
      await expect(routing.getByRole("row", { name: /Račun i uloge/ })).toContainText("administrator fakulteta vaša");
      await expect(routing.getByRole("row", { name: /Tehnički problem/ })).not.toContainText("vaša");
      expect(await serious(page)).toEqual([]);
    });

    // NF-O-STRANICE-PRAVA: a bar lists exactly the places its account opens, and no link to a page the server refuses it.
    for (const { account, path, heading, places } of [
      { account: "operator", path: "/operater/mjerila-pilota", heading: "Mjerila pilota", places: [
          ["Mjerila pilota", "/operater/mjerila-pilota"],
          ["Događaji sustava", "/operater/dogadaji"],
          ["Dnevnik radnji operatera", "/operater/dnevnik-operatera"],
          ["Sigurnosni ključ", "/operater/sigurnosni-kljuc"],
          ["Stanje sustava", "/operater/stanje-sustava"],
          ["Infrastruktura", "/operater/infrastruktura"],
          ["Aktivne sesije", "/operater/aktivne-sesije"],
          ["Pravni dodaci", "/operater/pravni-dodaci"],
      ] },
      { account: "network_engineer", path: "/operater/stanje-sustava", heading: "Stanje sustava", places: [
          ["Sigurnosni ključ", "/operater/sigurnosni-kljuc"],
          ["Stanje sustava", "/operater/stanje-sustava"],
          ["Infrastruktura", "/operater/infrastruktura"],
          ["Alati", "/operater/alati"],
          ["Postavke", "/operater/postavke"],
          ["Upute", "/operater/upute"],
      ] },
      { account: "app_admin", path: "/operater/postavke", heading: "Postavke", places: [
          ["Sigurnosni ključ", "/operater/sigurnosni-kljuc"],
          ["Postavke", "/operater/postavke"],
          ["Lektin popravak", "/operater/lektin-popravak"],
          ["Pravni dodaci", "/operater/pravni-dodaci"],
      ] },
    ]) {
      test(`NF-O-STRANICE-PRAVA: the bar of ${account} lists its places and no link to a page the server refuses it (${width} px, ${colorScheme})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        const seen = await fakeServer(page, [account]);
        await page.goto(`/aplikacija${path}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
        await setTheme(page, colorScheme);
        if (account === "operator") {
          const more = page.getByRole("navigation", { name: "Druge stranice operatera" });
          await expect(more.getByRole("link", { name: "Stanje sustava" })).toBeVisible();
          // The settings belong to the network engineer and the administrator: the home links the operator to none.
          await expect(page.locator('a[href*="/operater/postavke"]')).toHaveCount(0);
        }
        if (width < 800) await page.getByRole("button", { name: "Izbornik" }).click();
        const nav = page.getByRole("navigation", { name: NAV });
        for (const [label, href] of places) await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", `/aplikacija${href}`);
        await expect(nav.locator('a[href*="/operater/"]')).toHaveCount(places.length);
        for (const { label } of MOVED) await expect(page.getByRole("link", { name: label, exact: true })).toHaveCount(0);
        await expect(page.locator('a[href*="/ustanova/"], a[href*="dnevnik-radnji"], a[href*="prijave-problema"], a[href*="znak-ustanove"]')).toHaveCount(0);
        expect(await serious(page)).toEqual([]);
        expect(seen.filter((call) => /admin-actions|problem-reports|branding/.test(call))).toEqual([]);
      });
    }
  }
}

test("NF-O-STRANICE-PRAVA: an old /operater address forwards to the page's new one; the operator ends at its own home", async ({ page }) => {
  await fakeServer(page, ["institution_admin"]);
  await serveLog(page, ACTIONS);
  await answer(page, REPORTS, 200, { reports: [], truncated: false });
  for (const { old, now, label } of MOVED) {
    await page.goto(`/aplikacija${old}`);
    await expect(page).toHaveURL(new RegExp(`/aplikacija${now}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(label);
  }

  await page.unrouteAll();
  const seen = await fakeServer(page, ["network_engineer"]);
  for (const { old } of MOVED) {
    await page.goto(`/aplikacija${old}`);
    // OP-MREZNI-POCETNA: the network engineer's own home is the system health (the measures refuse it).
    await expect(page).toHaveURL(/\/aplikacija\/operater\/stanje-sustava$/);
  }
  expect(seen.filter((call) => /admin-actions|problem-reports|branding/.test(call))).toEqual([]);
});

test("NF-A-DNEVNIK-IMENA-WEB: names beside the role, filters narrow the rows, and 30 rows are paged 25 + 5", async ({ page }) => {
  await fakeServer(page, ["institution_admin"]);
  const many = Array.from({ length: 30 }, (_, n) => ({
    at: `2026-11-${String(1 + (n % 28)).padStart(2, "0")}T${String(8 + Math.floor(n / 28)).padStart(2, "0")}:00:00.000Z`,
    actorRole: n % 3 === 0 ? "operator" : "institution_admin", action: n % 2 === 0 ? "rule_published" : "hold_placed",
    subjectRole: null, outcome: "completed", actorName: n === 0 ? "Đuro Čakić" : n % 5 === 0 ? null : `Ogledna Osoba ${n}`,
  }));
  const asked = await serveLog(page, many);
  await page.goto("/aplikacija/ustanova/dnevnik-radnji");
  const log = page.getByRole("group", { name: "Radnje administratora, referade i operatera" });
  await expect(log.getByRole("listitem")).toHaveCount(25);
  await expect(page.getByText("Prikazano 1–25 od 30")).toBeVisible();
  await expect(log).toContainText("Ogledna Osoba 26 (administrator fakulteta)");
  expect(await serious(page)).toEqual([]);

  await page.getByRole("button", { name: "Sljedeća stranica" }).click();
  await expect(log.getByRole("listitem")).toHaveCount(5);
  await expect(page.getByText("Stranica 2 od 2")).toBeVisible();

  // One character asks for one more and changes nothing; the server is asked from the second one on.
  await page.getByLabel("Ime izvršitelja").fill("d");
  await expect(page.getByText("Upišite još jedan znak da pretraga krene.")).toBeVisible();
  await expect(page.getByText("Stranica 2 od 2")).toBeVisible();
  expect(asked).toEqual([""]);
  await page.getByLabel("Ime izvršitelja").fill("djuro");
  await expect(page.getByText("Nema radnji za odabrane filtre")).toBeVisible();
  await page.getByLabel("Ime izvršitelja").fill("duro cakic");
  await expect(log.getByRole("listitem")).toHaveCount(1);
  await expect(log).toContainText("Đuro Čakić (operater)");
  await page.getByRole("button", { name: "Očisti filtre" }).click();
  await page.getByRole("group", { name: "Uloga izvršitelja" }).getByRole("button", { name: "Operater" }).click();
  await expect(page.getByText(/Prikazano 1–10 od 10/)).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test("ARH-S9d: 60 actions are paged across the 50-entry server pages, and a filter returns to page 1", async ({ page }) => {
  await fakeServer(page, ["institution_admin"]);
  await serveLog(page, Array.from({ length: 60 }, (_, n) => ({
    at: new Date(Date.UTC(2026, 10, 28, 12) - n * 3_600_000).toISOString(), actorRole: "institution_admin",
    action: n === 59 ? "hold_placed" : "rule_published", subjectRole: null, outcome: "completed", actorName: `Ogledna Osoba ${n}`,
  })));
  await page.goto("/aplikacija/ustanova/dnevnik-radnji");
  const log = page.getByRole("group", { name: "Radnje administratora, referade i operatera" });
  await expect(page.getByText("Prikazano 1–25 od 60")).toBeVisible();
  // The count and the pages keep the card's own gap; a wrapper around them would lose it.
  const gaps = await page.getByRole("navigation", { name: "Stranice dnevnika radnji" }).evaluate((nav) => {
    const count = nav.previousElementSibling!, list = count.previousElementSibling!;
    const box = (el: Element) => el.getBoundingClientRect();
    return [box(count).top - box(list).bottom, box(nav).top - box(count).bottom];
  });
  for (const gap of gaps) expect(measuredGap(gap)).toBeGreaterThanOrEqual(8);
  await expectSpacedPager(page, "Stranice dnevnika radnji");
  const next = page.getByRole("button", { name: "Sljedeća stranica" });
  await next.click();
  await expect(page.getByText("Prikazano 26–50 od 60")).toBeVisible();
  await next.click();
  await expect(page.getByText("Prikazano 51–60 od 60")).toBeVisible();
  await expect(log.getByRole("listitem")).toHaveCount(10);
  await expect(log).toContainText("Ogledna Osoba 59");
  expect(await serious(page)).toEqual([]);

  await page.getByLabel("Radnja", { exact: true }).selectOption("hold_placed");
  await expect(page.getByText("Prikazano 1–1 od 1")).toBeVisible();
  await expect(log).toContainText("Ogledna Osoba 59");
});

// ARH-S9d: the kinds the server records, and one the contract does not list.
for (const width of [400, 1440]) {
  test(`ARH-S9d: new kinds of action are named and can be filtered, an unknown one is described in words (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await fakeServer(page, ["institution_admin"]);
    const kinds = ["course_setting_changed", "institution_setting_changed", "mentor_substitution_ended", "course_group_teacher_assigned", "thesis_stage_changed", "brand_new_kind", "rule_published"];
    await serveLog(page, kinds.map((action, n) => ({
      at: `2026-12-${String(20 - n).padStart(2, "0")}T09:00:00.000Z`, actorRole: "institution_admin", action, subjectRole: null, outcome: "completed", actorName: "Ogledna Osoba",
    })));
    await page.goto("/aplikacija/ustanova/dnevnik-radnji");
    const log = page.getByRole("group", { name: "Radnje administratora, referade i operatera" });
    await expect(log).toContainText("Postavka kolegija promijenjena");
    await setTheme(page, "dark");
    await expect(log).toContainText("Druga zabilježena radnja");
    await expect(page.locator("main")).not.toContainText("brand_new_kind");
    await page.getByLabel("Radnja", { exact: true }).selectOption("mentor_substitution_ended");
    await expect(page.getByText("Prikazano 1–1 od 1")).toBeVisible();
    await expect(log).toContainText("Zamjena mentora završena");
    expect(await serious(page)).toEqual([]);

    await answer(page, OPERATOR_LOG, 200, { truncated: false, entries: ["app_state", "infrastructure_permission", "institution_branding", "first_admin", "institution_onboarding"].map((action, n) => ({
      entryId: `00000000-0000-4000-8000-00000000000${n}`, operatorId: "abcdef12-0000-4000-8000-000000000001", action, outcome: "succeeded",
      at: `2026-12-${String(20 - n).padStart(2, "0")}T09:00:00.000Z`, institutionId: "00000000-0000-4000-8000-00000000000a",
    })) });
    await page.goto("/aplikacija/ustanova/radnje-operatera");
    const actions = page.getByRole("table", { name: "Radnje operatera na ustanovi" });
    await expect(actions).toContainText("Promjena stanja aplikacije");
    await setTheme(page, "dark");
    await page.getByLabel("Radnja", { exact: true }).selectOption("institution_branding");
    await expect(actions).toContainText("Promjena izgleda ustanove");
    await expect(actions).not.toContainText("Promjena stanja aplikacije");
    expect(await serious(page)).toEqual([]);
  });
}

test("ARH-S9d: the pages of the operator's actions on the institution are spaced from their buttons", async ({ page }) => {
  await fakeServer(page, ["institution_admin"]);
  await answer(page, OPERATOR_LOG, 200, { truncated: false, entries: Array.from({ length: 60 }, (_, n) => ({
    entryId: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`, operatorId: "abcdef12-0000-4000-8000-000000000001", action: "app_state", outcome: "succeeded",
    at: new Date(Date.UTC(2026, 11, 20, 9) - n * 3_600_000).toISOString(), institutionId: "00000000-0000-4000-8000-00000000000a",
  })) });
  await page.goto("/aplikacija/ustanova/radnje-operatera");
  await expect(page.getByText("Stranica 1 od 3")).toBeVisible();
  await expectSpacedPager(page, "Stranice zapisa");
});

test("OA-3, OA-7: empty, error with a retry, and no authority are each said in words", async ({ page }) => {
  await fakeServer(page, ["institution_admin"]);
  await serveLog(page, []);
  await page.goto("/aplikacija/ustanova/dnevnik-radnji");
  await expect(page.getByText("Još nema zabilježenih radnji")).toBeVisible();

  await page.unroute(isLog);
  let attempts = 0;
  await page.route(isLog, (route) => (attempts++ === 0 ? route.fulfill({ status: 503, json: { error: "unavailable" } }) : logPage(route, ACTIONS)));
  await page.goto("/aplikacija/ustanova/dnevnik-radnji");
  await expect(page.getByText("Dnevnik radnji trenutačno nije moguće učitati. Pokušajte ponovno.")).toBeVisible();
  await page.getByRole("button", { name: "Pokušajte ponovno" }).click();
  await expect(page.getByRole("group", { name: "Radnje administratora, referade i operatera" })).toBeVisible();

  await answer(page, REPORTS, 403, { error: "forbidden" });
  await page.goto("/aplikacija/ustanova/prijave-problema");
  await expect(page.getByText("Nemate ovlasti za prijave problema.")).toBeVisible();
  await page.unroute(`**${REPORTS}`);
  await answer(page, REPORTS, 200, { reports: [], truncated: false });
  await page.goto("/aplikacija/ustanova/prijave-problema");
  await expect(page.getByText("Nema prijava")).toBeVisible();
});

test("OA-7: a report's state changes only after the server confirms it; a refusal leaves it as it was", async ({ page }) => {
  await fakeServer(page, ["institution_admin"]);
  // The page rereads the list after a confirmed change, so the fake list changes only with the accepted POST.
  let saved = false;
  await page.route(`**${REPORTS}`, (route) => route.fulfill({ json: { truncated: false, reports: [report(1, saved ? { status: "resolved", statusChangedAt: "2026-11-24T08:00:00.000Z", statusChangedByRole: "institution_admin", statusChangedByMe: true } : {})] } }));
  const posts: { path: string; body: unknown }[] = [];
  let status = 200;
  await page.route("**/api/v1/problem-reports/*/status", (route) => {
    posts.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
    saved = status === 200;
    return saved
      ? route.fulfill({ json: { reference: "PR-00000000A1", status: "resolved", statusChangedAt: "2026-11-24T08:00:00.000Z" } })
      : route.fulfill({ status, json: { error: "forbidden" } });
  });
  await page.goto("/aplikacija/ustanova/prijave-problema");
  await page.getByRole("button", { name: /^Grupiranje:/ }).click();
  await page.getByRole("button", { name: "Bez grupiranja", exact: true }).click();
  const row = page.getByRole("listitem").filter({ hasText: /^Prijava br\. 1\b/ });
  await expect(row).toContainText("zaprimljeno");
  status = 403;
  await row.getByRole("button", { name: /Označi riješenom/ }).click();
  await expect(page.getByText("Promjena nije upisana. Nemate pravo na ovu radnju.", { exact: true })).toBeVisible();
  await expect(row).toContainText("zaprimljeno");
  status = 200;
  await row.getByRole("button", { name: /Označi riješenom/ }).click();
  await expect(page.getByText(/^Stanje prijave br\. 1 od .+ je promijenjeno\.$/)).toBeVisible();
  await expect(row).toContainText("riješeno");
  expect(posts).toEqual([
    { path: "/api/v1/problem-reports/PR-00000000A1/status", body: { status: "resolved" } },
    { path: "/api/v1/problem-reports/PR-00000000A1/status", body: { status: "resolved" } },
  ]);
});

test("OA-3, OA-7: a teacher and a student are led home from the administrator's pages and read nothing", async ({ page }) => {
  for (const [roles, home] of [[["teacher"], /\/aplikacija(\/fakultet\/izm)?\/nastavnik\/moji-kolegiji$/], [["student"], /\/aplikacija(\/fakultet\/izm)?\/student\/moji-zadaci$/]] as const) {
    await page.unrouteAll();
    const seen = await fakeServer(page, [...roles]);
    for (const { now } of MOVED) {
      await page.goto(`/aplikacija${now}`);
      await expect(page).toHaveURL(home);
    }
    // The shell of a faculty's person reads the institution's mark for its own frame (GET); the pages' reads and the save never leave.
    expect(seen.filter((call) => /admin-actions|problem-reports|^PUT /.test(call))).toEqual([]);
  }
});

/**
 * The export routes for a session of `roles`: the list as given, and the request's answers in turn
 * (the last one repeats). Only the registry office records a request (SRV-1308), so the POST is
 * answered only for a session that is not the administrator's; the administrator's would be a 403.
 */
async function fakeExports(page: Page, roles: string[], replies: number[]) {
  const seen = { list: 0, posts: 0 };
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(roles) }));
  await page.route("**/api/v1/institution/student-data-exports", (route) => {
    if (route.request().method() === "GET") { seen.list += 1; return route.fulfill({ json: EXPORTS }); }
    seen.posts += 1;
    if (roles.includes("institution_admin")) return route.fulfill({ status: 403, json: { error: "forbidden" } });
    const status = replies[Math.min(seen.posts - 1, replies.length - 1)] ?? 201;
    return status === 201
      ? route.fulfill({ status, json: { exportId: "55555555-5555-4555-8555-555555555555" } })
      : route.fulfill({ status, json: { error: "conflict" } });
  });
  return seen;
}

const REQUEST_FORM = "Zahtjev za izvoz podataka studenta";

async function requestFor(page: Page, studentId: string) {
  const form = page.getByRole("region", { name: REQUEST_FORM });
  await form.getByLabel("Oznaka studenta").fill(studentId);
  await form.getByLabel("Isprava kojom je provjeren identitet").selectOption("student_card");
  await form.getByLabel("Provjerio/la sam identitet studenta uživo").check();
  await form.getByLabel("Oznaka provjere").fill("Spis 12/2026");
  // Keyboard: the request is sent with Enter from the last field.
  await form.getByLabel("Oznaka provjere").press("Enter");
}

for (const width of [390, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`OA-6: the administrator sees the states in words and records nothing (${width} px, ${colorScheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const seen = await fakeExports(page, ["institution_admin"], [201]);
      await page.goto("/aplikacija/ustanova/izvoz-podataka");
      await page.getByRole("button", { name: "Proširi sve", exact: true }).click();
      await setTheme(page, colorScheme);
      for (const state of ["Čeka odobrenje", "Odobren", "Preuzet", "Istekao"]) await expect(page.getByRole("listitem").getByText(state, { exact: true })).toBeVisible();
      await expect(page.getByText("Preuzet ili istekao: zahtjev je zatvoren", { exact: false })).toBeVisible();
      // One person records a request (the registry office), another approves it (the administrator).
      await expect(page.getByRole("region", { name: REQUEST_FORM })).toHaveCount(0);
      expect(seen.posts).toBe(0);
      expect(await serious(page)).toEqual([]);
    });

    test(`OA-6: the registry office records a request, and a second one for the same student is refused unsent (${width} px, ${colorScheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const seen = await fakeExports(page, ["teacher"], [201]);
      await page.goto("/aplikacija/ustanova/izvoz-podataka");
      await expect(page.getByRole("region", { name: REQUEST_FORM })).toBeVisible();
      await setTheme(page, colorScheme);
      expect(await serious(page)).toEqual([]);

      await requestFor(page, STUDENT);
      await expect(page.getByText("Zahtjev je poslan. Izvoz će pokrenuti administrator ustanove.")).toBeVisible();
      expect(seen.posts).toBe(1);

      await requestFor(page, STUDENT.toUpperCase());
      await expect(page.locator("main").getByRole("alert")).toHaveText(WARNING);
      expect(seen.posts).toBe(1);
      // The registry office does not read the administrator's list.
      expect(seen.list).toBe(0);
      expect(await serious(page)).toEqual([]);
    });
  }
}

test("OA-6: the server's 409 is the same warning, and the student is then refused on the page", async ({ page }) => {
  const seen = await fakeExports(page, ["teacher"], [409]);
  await page.goto("/aplikacija/ustanova/izvoz-podataka");
  await expect(page.getByRole("region", { name: REQUEST_FORM })).toBeVisible();
  await setTheme(page, "dark");
  await requestFor(page, STUDENT);
  await expect(page.locator("main").getByRole("alert")).toHaveText(WARNING);
  await requestFor(page, STUDENT);
  await expect(page.locator("main").getByRole("alert")).toHaveText(WARNING);
  expect(seen.posts).toBe(1);
  expect(await serious(page)).toEqual([]);
});
