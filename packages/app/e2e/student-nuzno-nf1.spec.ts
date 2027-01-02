// WEB-NUZ-NF1 (NF-1 P-1, P-3, P-10, P-11, P-15): the bell over the contract's inbox,
// the deadline tag on the student's home, one code rule from the home card to E-5,
// the text for too many enrolment attempts and the refused sign-in. Every person,
// course and identifier here is invented; the server is faked per test.
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d21";
const LATE = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e521";
const EXTENDED = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e522";
const N1 = "00000000-0000-4000-8000-00000000f101";
const N2 = "00000000-0000-4000-8000-00000000f102";
const N3 = "00000000-0000-4000-8000-00000000f103";
const N4 = "00000000-0000-4000-8000-00000000f104";
const QUESTIONNAIRE = "b0000000-0000-4000-8000-000000000001";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations).toEqual([]);
}

/** A signed-in student with one late assignment and one whose extension still runs. */
async function student(page: Page, readAt = (): string | null => null) {
  const seen = { reads: [] as string[], enrolments: [] as unknown[] };
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij medija", assignments: [
      { id: LATE, title: "Sažetak oglednog članka", dueAt: "2026-01-10T10:00:00.000Z", noticeFirst: false },
      { id: EXTENDED, title: "Esej o oglednom gradu", dueAt: "2026-01-12T10:00:00.000Z", noticeFirst: false, extendedDueAt: "2099-12-31T22:59:00.000Z" },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill({
    json: { notifications: [
      { id: N1, kind: "assignment_version", targetId: LATE, createdAt: "2026-11-20T08:00:00.000Z", readAt: readAt() },
      // A kind the app does not know yet: skipped, not "unavailable".
      { id: N2, kind: "grade_published", targetId: LATE, createdAt: "2026-11-20T09:00:00.000Z", readAt: null },
      { id: N3, kind: "deadline_reminder", targetId: EXTENDED, createdAt: "2026-11-19T08:00:00.000Z", readAt: "2026-11-19T09:00:00.000Z" },
    ], nextBefore: null },
  }));
  // The questionnaires page of the inbox (SRV #1167): empty here; one test below brings a line.
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill({ json: { kinds: [] } }));
  await page.route("**/api/v1/notifications/*/read", (route) => {
    seen.reads.push(new URL(route.request().url()).pathname);
    expect(route.request().method()).toBe("POST");
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/student/enrollments", (route) => {
    // The home also reads the enrolments (GET); only the code POST is the attempt under test.
    if (route.request().method() === "GET") return route.fulfill({ json: { enrollments: [] } });
    seen.enrolments.push(route.request().postDataJSON());
    return route.fulfill({ status: 429, json: { code: "too_many_attempts" } });
  });
  return seen;
}

for (const width of [390, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`P-3: a passed deadline and a running extension are told apart on the home page (${width} px, ${colorScheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await student(page);
      await page.goto("/aplikacija/student/moji-zadaci");
      const late = page.locator(`#mz-${LATE}`);
      const extended = page.locator(`#mz-${EXTENDED}`);
      const task = page.getByRole("region", { name: "Odabrani zadatak" });
      await expect(late).toContainText(/Prije \d+ dana/);
      await setTheme(page, colorScheme);
      await expect(extended).not.toContainText(/Prije \d+ dana/);
      await expect(page.getByRole("heading", { level: 3, name: "Rok prošao" })).toBeVisible();
      if (await late.getAttribute("aria-expanded") === "false") await late.click();
      await expect(task).toContainText("Rok je prošao");
      await expect(task).toContainText("10. 1.");
      await expect(task.getByRole("link", { name: "Započni rad: Sažetak oglednog članka" })).toBeVisible();
      await axe(page);
      await extended.click();
      await expect(task).toContainText("produljeni rok, četvrtak, 31. 12.");
      await expect(task).toContainText("Izvorni rok je prošao 12. siječnja 2026.");
      await expect(task).not.toContainText("Rok je prošao");
      await axe(page);
    });
  }
}

test("P-1: the bell counts only known unread kinds, opens the list, and marks an entry read on the way", async ({ page }) => {
  const seen = await student(page);
  await page.goto("/aplikacija/student/moji-zadaci");
  const bell = page.getByRole("button", { name: "Obavijesti, nepročitanih: 1" });
  await expect(bell).toBeVisible();
  await bell.click();
  const list = page.getByRole("dialog", { name: "Popis obavijesti" });
  // PORUKE-WEB: the panel's head also links to the conversations; the lines are the links of the list items.
  await expect(list.getByRole("listitem").getByRole("link")).toHaveCount(2);
  await expect(list.getByRole("link", { name: "Poruke", exact: true })).toHaveAttribute("href", "/aplikacija/poruke");
  await expect(list.getByRole("link", { name: /Nova verzija zadatka/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Rok za zadatak Esej o oglednom gradu: / })).toBeVisible();
  await axe(page);
  await list.getByRole("link", { name: /Nova verzija zadatka/ }).click();
  await expect(page).toHaveURL(new RegExp(`/aplikacija/student/zadatak/${LATE}$`));
  await expect.poll(() => seen.reads).toEqual([`/api/v1/notifications/${N1}/read`]);
});

test("P-1: a failed mark-read keeps the unread badge until the server confirms the retry", async ({ page }) => {
  const home = "/aplikacija/student/moji-zadaci";
  const markPath = `/api/v1/notifications/${N1}/read`;
  const confirmedAt = "2026-11-20T10:00:00.000Z";
  let readAt: string | null = null;
  let attempts = 0;
  await page.clock.install();
  await student(page, () => readAt);
  await page.route(`**${markPath}`, (route) => {
    expect(route.request().method()).toBe("POST");
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: { code: "unavailable" } });
    readAt = confirmedAt;
    return route.fulfill({ status: 204 });
  });
  const inboxResponse = () => page.waitForResponse((response) =>
    response.request().method() === "GET" && new URL(response.url()).pathname === "/api/v1/notifications",
  );
  const markResponse = () => page.waitForResponse((response) =>
    response.request().method() === "POST" && new URL(response.url()).pathname === markPath,
  );

  await page.goto(home);
  const bell = page.getByRole("button", { name: /^Obavijesti(?:, nepročitanih: \d+)?$/ });
  await expect(bell).toHaveAccessibleName("Obavijesti, nepročitanih: 1");
  await bell.click();
  const list = page.getByRole("dialog", { name: "Popis obavijesti" });
  const row = list.getByRole("listitem").filter({ has: page.getByRole("link", { name: /^Nova verzija zadatka/ }) });
  const markRead = row.getByRole("button", { name: /^Pročitano: Nova verzija zadatka/ });
  const unread = row.getByText("Novo", { exact: true });
  await expect(unread).toBeVisible();
  // A narrow panel folds the row's own actions behind its "Mogućnosti" button (#3910).
  await row.getByRole("button", { name: /^Mogućnosti: Nova verzija zadatka/ }).click();

  const [failed, refreshed] = await Promise.all([markResponse(), inboxResponse(), markRead.click()]);
  expect(failed.status()).toBe(503);
  expect((await refreshed.json()).notifications).toContainEqual(expect.objectContaining({ id: N1, readAt: null }));
  expect(attempts).toBe(1);
  await expect(bell).toHaveAccessibleName("Obavijesti, nepročitanih: 1");
  await expect(markRead).toBeEnabled();
  await expect(unread).toBeVisible();

  const [marked] = await Promise.all([markResponse(), markRead.click()]);
  expect(marked.status()).toBe(204);
  await expect(bell).toHaveAccessibleName("Obavijesti");
  // The host applies 204 at once; the next scheduled read brings the server's timestamp.
  const [synced] = await Promise.all([inboxResponse(), page.clock.fastForward(60_000)]);
  expect((await synced.json()).notifications).toContainEqual(expect.objectContaining({ id: N1, readAt: confirmedAt }));
  await expect(row).toBeVisible();
  await expect(unread).toHaveCount(0);
  await expect(markRead).toHaveCount(0);
  await expect(bell).toHaveAccessibleName("Obavijesti");
  await expect(page).toHaveURL(new RegExp(`${home}$`));
  expect(attempts).toBe(2);
});

test("VIZ-OBAVIJESTI: an opened questionnaire is a line of the bell, leads to the questionnaires and is marked read on the way", async ({ page }) => {
  const seen = await student(page);
  await page.route("**/api/v1/student/questionnaires", route => route.fulfill({
    json: { questionnaires: [{ id: QUESTIONNAIRE, courseId: COURSE, title: "Ogledni upitnik", participated: false }] },
  }));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({
    json: { notifications: [{ id: N4, kind: "questionnaire_opened", targetId: QUESTIONNAIRE, courseId: COURSE, createdAt: "2026-11-21T08:00:00.000Z", readAt: null }], nextBefore: null },
  }));
  await page.goto("/aplikacija/student/moji-zadaci");
  await page.getByRole("button", { name: "Obavijesti, nepročitanih: 2" }).click();
  const list = page.getByRole("dialog", { name: "Popis obavijesti" });
  await list.getByRole("link", { name: /Otvoren je novi upitnik/ }).click();
  await expect(page).toHaveURL(new RegExp(`/aplikacija/student/upitnici#upitnik-${QUESTIONNAIRE}$`));
  await expect(page.locator(`#upitnik-${QUESTIONNAIRE}`)).toBeInViewport();
  await expect.poll(() => seen.reads).toEqual([`/api/v1/notifications/${N4}/read`]);
});

test("P-1: an unavailable inbox says so and does not claim there are none", async ({ page }) => {
  await student(page);
  await page.route("**/api/v1/notifications", (route) => route.fulfill({ status: 503, json: { code: "unavailable" } }));
  await page.goto("/aplikacija/student/moji-zadaci");
  await page.getByRole("button", { name: "Obavijesti" }).click();
  await expect(page.getByRole("dialog", { name: "Popis obavijesti" })).toContainText("Obavijesti trenutačno nisu dostupne. To ne znači da ih nema.");
});

test("P-11 and P-10: the home has no code card (Daniel 6. 12.); E-5 cleans a carried code; too many attempts has its own text, apart from the field", async ({ page }) => {
  const seen = await student(page);
  await page.goto("/aplikacija/student/moji-zadaci");
  await expect(page.getByRole("heading", { name: "Moji zadaci" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Imate kod novog kolegija?" })).toHaveCount(0);
  await page.goto("/aplikacija/student/upis-u-kolegij?kod=kol-d%202026");
  const field = page.getByRole("textbox");
  await expect(field).toHaveValue("KOLD2026");
  await expect(field).toHaveAttribute("maxlength", "512");

  await page.getByRole("button", { name: "Upiši" }).click();
  const alert = page.getByRole("main").getByRole("alert").filter({ hasText: "Previše pokušaja" });
  await expect(alert).toHaveText("Previše pokušaja. Pričekajte malo i pokušajte ponovno ili se javite nastavniku.");
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveValue("KOLD2026");
  expect(seen.enrolments).toEqual([{ code: "KOLD2026" }]);
  await axe(page);
});

test("P-15: a refused sign-in has its own text, names the faculty administrator and offers no retry", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ status: 401, json: { code: "unauthorized" } }));
  await page.goto("/aplikacija/prijava?greska=login_refused");
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert.getByRole("heading", { level: 2 })).toHaveText("Prijava je odbijena");
  await expect(alert).toContainText("To nije kvar prijave i ponovni pokušaj ga neće promijeniti.");
  await expect(alert).toContainText("Javite se koordinatoru (administratoru fakulteta) na svojoj ustanovi.");
  await expect(alert.getByRole("link", { name: "Pokušaj ponovno" })).toHaveCount(0);
  await expect(alert.getByRole("link", { name: "Na početnu" })).toHaveAttribute("href", "/");
  await axe(page);

  await page.goto("/aplikacija/prijava?greska=provider_unavailable");
  await expect(page.getByRole("main").getByRole("alert").getByRole("heading", { level: 2 })).toHaveText("AAI@EduHr trenutačno ne odgovara");

  await page.goto("/aplikacija/prijava?stanje=bezuloge");
  const card = page.getByRole("status").filter({ hasText: "Prijava je uspjela" });
  await expect(card).toContainText("Ulogu dodjeljuje administrator fakulteta.");
});

test("P-1: the bell works from the keyboard: Enter opens the list, Tab reaches an entry, Escape closes it", async ({ page }) => {
  const seen = await student(page);
  await page.goto("/aplikacija/student/moji-zadaci");
  const bell = page.getByRole("button", { name: "Obavijesti, nepročitanih: 1" });
  await bell.focus();
  await page.keyboard.press("Enter");
  const list = page.getByRole("dialog", { name: "Popis obavijesti" });
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(bell).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(list).toBeVisible();
  let reached = false;
  // The focus enters at the heading: the head's buttons, the views "Sve" to "Arhivirano", the kinds and each earlier line's own buttons (open, mark read, snooze, archive) come before this link.
  for (let i = 0; i < 40 && !reached; i += 1) {
    await page.keyboard.press("Tab");
    reached = await list.getByRole("link", { name: /Rok za zadatak Esej o oglednom gradu: / }).evaluate((el) => el === document.activeElement);
  }
  expect(reached).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/aplikacija/student/zadatak/${EXTENDED}$`));
  await expect.poll(() => seen.reads).toEqual([`/api/v1/notifications/${N3}/read`]);
});
