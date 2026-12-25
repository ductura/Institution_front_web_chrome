// ARH-G5: the parts of the old e2e/nastavnik-val5.spec.js that no spec of the new screens covered:
// the submitted work's receipt with its fingerprint for the clipboard, the overview sorted by keyboard,
// a mentorship request decided once, and the student's own log of who opened the work.
// The server is faked per test over the contract; every person, text and identifier is invented.
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";
import { DOKUMENT_T1, REVIZIJA_T1 } from "../test-fakes/viz-predaja";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const main = (page: Page) => page.locator("main");
const UNAVAILABLE = { status: 503, json: { code: "unavailable" } };

/** The scenario's server for the teacher, with the submission the teacher has confirmed. */
async function scenario(page: Page) {
  const server = generatedServer("puno", { potvrdeniRad: true });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = server.answer("teacher", req.method(), new URL(req.url()).pathname, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

async function teacherSession(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
}

test("the teacher opens what the student submitted and takes the whole fingerprint", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await scenario(page);
  const read = page.waitForResponse((r) => /\/teacher\/assignments\/[^/]+\/students\/[^/]+\/submission$/.test(new URL(r.url()).pathname) && r.ok());
  await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}/predaja`);
  const { receipt } = await (await read).json();
  await expect(page.getByRole("heading", { level: 1, name: "Što je student predao" })).toBeVisible();
  await expect(main(page).getByRole("heading", { level: 2, name: /^Predano / })).toBeVisible();
  await expect(main(page).getByRole("heading", { name: "Otisak predanog teksta" })).toBeVisible();

  const copy = main(page).getByRole("button", { name: "Stavi otisak u međuspremnik" });
  await copy.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Otisak je u međuspremniku (64 znaka, bez razmaka).")).toBeVisible();
  const fingerprint = await page.evaluate(() => navigator.clipboard.readText());
  expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
  expect(fingerprint).toBe(receipt.payload.artifactSha256);
  await settle(page);
  await axe(page, info, "potvrda-nastavnika-dark");
  await setTheme(page, "light");
  await axe(page, info, "potvrda-nastavnika-light");
});

const K1 = "6b1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e11";
const A1 = "6b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const HOLDER = "6b3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31";
const PEOPLE = [
  { studentId: "6b2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c21", givenName: "Ana", documentId: "izmisljeni-rad-1", workState: "submitted", requestedMinute: "2026-11-05T20:14:00.000Z" },
  { studentId: "6b2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c22", givenName: "Iva", documentId: "izmisljeni-rad-2", workState: "in_progress", requestedMinute: null },
  { studentId: "6b2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c23", givenName: "Luka", documentId: null, workState: "not_started", requestedMinute: null },
  { studentId: "6b2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c24", givenName: "Mia", documentId: "izmisljeni-rad-4", workState: "submitted", requestedMinute: "2026-11-03T09:30:00.000Z" },
];

/** One course with one assignment; `broken` names the read that answers 503 until it is lifted. */
async function overview(page: Page) {
  let broken: "courses" | "overview" | null = null;
  await teacherSession(page);
  const answer = (path: string, body: unknown, status = 200) =>
    page.route(`**/api/v1${path}`, (route) => route.request().method() === "GET" ? route.fulfill({ status, json: body }) : route.fallback());
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(broken === "courses" ? UNAVAILABLE : { json: { courses: [{
    id: K1, name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{ id: A1, title: "Ogledni seminar", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2099-12-15T22:59:00.000Z", currentVersion: 1, enrolledStudents: PEOPLE.length }],
  }] } }));
  await answer(`/courses/${K1}/team/view`, { role: "holder", holderId: HOLDER, assistants: [], students: [], groups: [] });
  await answer(`/courses/${K1}/team/candidates`, { candidates: [] });
  await answer(`/courses/${K1}/team`, { holderId: HOLDER, assistantIds: [] });
  await answer("/institution/assignments/*", { code: "not_found" }, 404);
  const person = ({ studentId, givenName }: (typeof PEOPLE)[number]) => ({ studentId, givenName, familyName: "Oglednić", groupName: "Grupa 2" });
  await answer(`/teacher/courses/${K1}/students`, { students: PEOPLE.map((p) => ({
    ...person(p), assignments: [{ assignmentId: A1, documentId: p.documentId, workState: p.workState }],
  })) });
  const submitted = (p: (typeof PEOPLE)[number]) => p.requestedMinute !== null;
  // An outage closes both versions of the route: a 503 of the first one alone means withheld names (ARH-S8c).
  await page.route(new RegExp(`/api/v1/teacher/assignments/${A1}/overview(-v2)?$`), (route) => route.fulfill(broken === "overview" ? UNAVAILABLE : {
    json: { students: PEOPLE.map((p) => ({
      ...person(p), submitted: submitted(p), requestedMinute: p.requestedMinute, afterDeadline: submitted(p) ? false : null, evidenceRecord: submitted(p) ? "continuous" : null,
    })) },
  }));
  await answer(`/teacher/assignments/${A1}/submissions`, {
    submissions: PEOPLE.filter(submitted).map((p) => ({ studentId: p.studentId, documentId: p.documentId, submitted: true, revision: 3, requestedMinute: p.requestedMinute, afterDeadline: false })),
  });
  await answer(`/teacher/assignments/${A1}/deadline-extensions`, { extensions: [{
    id: "6b4b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c41", scope: "one", studentId: PEOPLE[1]!.studentId, previousDueAt: "2099-12-15T22:59:00.000Z",
    dueAt: "2099-12-20T22:59:00.000Z", reasonId: "justified", createdBy: HOLDER, createdAt: "2026-11-20T08:00:00.000Z",
  }] });
  return { break: (value: typeof broken) => { broken = value; } };
}

test.describe("zbirni pregled", () => {
  test("the table is sorted by keyboard, says each state in words and leads to the work", async ({ page }, info) => {
    await overview(page);
    await page.goto("/aplikacija/nastavnik/zbirni-pregled");
    const all = page.getByRole("button", { name: "Proširi sve" });
    await all.click();
    const table = page.getByRole("table", { name: "Studenti i predaje" });
    await expect(table).toBeVisible();
    const names = async () => (await table.getByRole("button", { name: /Oglednić/ }).allInnerTexts()).map((t) => /Ana|Iva|Luka|Mia/.exec(t)?.[0]);
    const header = (name: string) => table.getByRole("columnheader", { name });
    const press = async (name: string) => {
      const sort = header(name).getByRole("button");
      await sort.focus();
      await page.keyboard.press("Enter");
      await expect(sort).toBeFocused();
    };
    for (const state of ["predano", "u pisanju, rok produljen", "nije započeo"]) {
      await expect(table.getByText(state, { exact: true }).first()).toBeVisible();
    }

    await press("Student");
    const first = await header("Student").getAttribute("aria-sort");
    expect(["ascending", "descending"]).toContain(first);
    const byName = ["Ana", "Iva", "Luka", "Mia"];
    expect(await names()).toEqual(first === "ascending" ? byName : [...byName].reverse());
    await press("Student");
    await expect(header("Student")).toHaveAttribute("aria-sort", first === "ascending" ? "descending" : "ascending");
    expect(await names()).toEqual(first === "ascending" ? [...byName].reverse() : byName);

    await press("Predaja");
    await expect(header("Predaja")).toHaveAttribute("aria-sort", /ascending|descending/);
    await expect(header("Student")).not.toHaveAttribute("aria-sort", /ascending|descending/);
    // Mia submitted two days before Ana.
    const order = (await names()).filter((n) => n === "Ana" || n === "Mia");
    expect(order).toEqual(await header("Predaja").getAttribute("aria-sort") === "ascending" ? ["Mia", "Ana"] : ["Ana", "Mia"]);
    await settle(page);
    await axe(page, info, "zbirni-pregled-dark");
    await setTheme(page, "light");
    await axe(page, info, "zbirni-pregled-light");

    await table.getByRole("button", { name: /Ana Oglednić/ }).click();
    await expect(page.getByRole("link", { name: "Otvori rad: Ana Oglednić" })).toHaveAttribute("href", /\/nastavnik\/rad\/izmisljeni-rad-1/);
  });

  test("a read that failed is said so and can be repeated, never shown as an empty list", async ({ page }, info) => {
    const server = await overview(page);
    server.break("courses");
    await page.goto("/aplikacija/nastavnik/zbirni-pregled");
    await expect(main(page).getByText("Zbirni pregled trenutačno nije dostupan. Pokušajte ponovno.")).toBeVisible();
    await expect(page.getByTestId("n17-card")).toHaveCount(0);
    await settle(page);
    await axe(page, info, "zbirni-pregled-nedostupan");

    server.break("overview");
    await main(page).getByRole("button", { name: "Pokušaj ponovno" }).click();
    await page.getByRole("button", { name: "Proširi sve" }).click();
    const card = page.getByTestId("n17-card");
    await expect(card.getByRole("alert")).toHaveText("Predaje ovog zadatka trenutačno nisu dostupne. Pokušajte ponovno.");

    server.break(null);
    await card.getByRole("button", { name: "Pokušaj ponovno" }).click();
    await expect(page.getByText("Predaje ovog zadatka trenutačno nisu dostupne.", { exact: false })).toHaveCount(0);
    await expect(page.getByTestId("n17-submission-count")).toBeVisible();
  });
});

const REQUEST = "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2b01";
const MENTORSHIP = "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2a01";

/** One request waits; an approval that the server kept turns it into a mentorship. */
async function requests(page: Page) {
  let approved = false;
  let refuse = false;
  let writes = 0;
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await teacherSession(page);
  await page.route("**/api/v1/teacher/mentorship-requests", (route) => route.fulfill({ json: { requests: approved ? [] : [
    { requestId: REQUEST, student: { givenName: "Ana", familyName: "Oglednić" }, workType: "bachelor_thesis", requestedAt: "2026-11-04T09:00:00.000Z" },
  ] } }));
  await page.route("**/api/v1/teacher/mentorships", (route) => route.fulfill({ json: { works: approved ? [
    { mentorshipId: MENTORSHIP, assignmentId: T1, documentId: "izmisljeni-rad-1", student: { givenName: "Ana", familyName: "Oglednić" }, title: "Ogledni rad o gradu", workType: "bachelor_thesis", workState: "in_progress" },
  ] : [] } }));
  await page.route("**/api/v1/mentorships/*/key-dates", (route) => route.fulfill({ json: { dates: [] } }));
  await page.route("**/api/v1/works/*/milestone-states", (route) => route.fulfill({ json: { milestones: [] } }));
  await page.route("**/api/v1/works/*/consultation-slots", (route) => route.fulfill({ json: { slots: [] } }));
  await page.route(`**/api/v1/mentorship-requests/${REQUEST}/approve`, async (route) => {
    writes++;
    if (refuse) return route.fulfill(UNAVAILABLE);
    await held;
    approved = true;
    return route.fulfill({ json: { requestId: REQUEST, state: "approved", mentorshipId: MENTORSHIP } });
  });
  await page.goto("/aplikacija/nastavnik/radovi-uz-mentora#zahtjevi");
  const row = page.getByTestId("mentorship-request");
  await expect(page.getByRole("heading", { level: 1, name: "Radovi uz mentora" })).toBeVisible();
  if (!await row.isVisible()) await page.getByRole("button", { name: /^Zahtjevi/ }).click();
  await expect(row).toHaveCount(1);
  return { row, release: () => release(), refuse: () => { refuse = true; }, writes: () => writes };
}

test.describe("zahtjev za mentorstvo", () => {
  test("one approval is one write, and only the server's answer makes the mentorship", async ({ page }, info) => {
    const server = await requests(page);
    await settle(page);
    await axe(page, info, "zahtjevi-dark");
    await setTheme(page, "light");
    await axe(page, info, "zahtjevi-light");
    const approve = server.row.getByRole("button", { name: "Odobri: Ana Oglednić" });
    await approve.focus();
    await page.keyboard.press("Enter");
    await expect(server.row.getByText("Odobrava se…")).toBeVisible();
    await expect(server.row.getByRole("button", { name: "Odbij: Ana Oglednić" })).toBeDisabled();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Zahtjev je odobren; mentorstvo je nastalo.")).toHaveCount(0);
    server.release();

    // The server's answer is what the page reads again: the request is gone and the mentorship is there.
    await expect(server.row).toHaveCount(0);
    await expect(main(page).getByText("Ogledni rad o gradu").first()).toBeAttached();
    // What was decided outlives that read.
    await expect(main(page).getByText("Zahtjev je odobren; mentorstvo je nastalo.")).toBeVisible();
    expect(server.writes()).toBe(1);
  });

  test("a decision with an unknown outcome keeps the request and asks for a fresh read", async ({ page }) => {
    const server = await requests(page);
    server.refuse();
    await server.row.getByRole("button", { name: "Odobri: Ana Oglednić" }).click();
    await expect(page.getByText("Nije poznato je li odluka zabilježena. Osvježite stranicu prije novog pokušaja.")).toBeVisible();
    await expect(server.row).toHaveCount(1);
    await expect(page.getByText("Zahtjev je odobren; mentorstvo je nastalo.")).toHaveCount(0);
  });
});

test.describe("dnevnik pristupa", () => {
  const LOG = `/aplikacija/student/radni-prostor/${T1}/dnevnik-pristupa`;
  const entry = (n: number, at: string, role: string, surface: string, givenName: string) => ({
    id: `5b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c0${n}`, at, role, surface, reader: { givenName, familyName: "Ogledni" },
  });
  /** The student's log is read for a submitted work: its receipt is what names the document. */
  const log = async (page: Page, answer: () => object) => {
    const server = generatedServer("puno");
    const sent = server.answer("student", "POST", "/api/v1/submission/v4", JSON.stringify({ assignmentId: T1, documentId: DOKUMENT_T1, revision: REVIZIJA_T1 }));
    if (sent === "hang" || sent.status !== 200) throw new Error("The scenario's server did not take the submission.");
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await page.route("**/api/v1/**", (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (path.endsWith("/student/assignment-work")) return route.fulfill({ json: { assignments: [{ assignmentId: T1, workState: "submitted" }] } });
      const result = server.answer("student", req.method(), path, req.postData());
      return result === "hang" ? undefined : route.fulfill(result);
    });
    await page.route(`**/api/v1/works/${DOKUMENT_T1}/access*`, (route) => route.fulfill(answer()));
  };

  test("the student reads who opened the work, when and what", async ({ page }, info) => {
    await log(page, () => ({ json: { days: [
      { date: "2026-11-05", entries: [entry(1, "2026-11-05T13:10:00.000Z", "teacher", "declaration", "Petar")] },
      { date: "2026-11-04", entries: [entry(2, "2026-11-04T08:30:00.000Z", "mentor", "submitted_text", "Jana")] },
    ], next: null, continued: false } }));
    await page.goto(LOG);
    await expect(page.getByRole("heading", { level: 1, name: "Tko je otvorio Vaš rad" })).toBeVisible();
    await expect(main(page).getByText("Vrijeme je zaokruženo na 5 minuta.", { exact: false })).toBeVisible();
    const rows = main(page).locator(".access-log__row");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Petar Ogledni");
    await expect(rows.nth(0)).toContainText("nastavnik kolegija");
    await expect(rows.nth(0)).toContainText("Izjava uz rad");
    await expect(rows.nth(0).locator("time")).toHaveText("14:10–14:15");
    await expect(rows.nth(1)).toContainText("Jana Ogledni");
    await expect(rows.nth(1)).toContainText("mentor");
    await expect(rows.nth(1)).toContainText("Predani tekst");
    await expect(main(page).getByRole("heading", { name: "Četvrtak, 5. studenoga 2026." })).toBeVisible();
    await expect(main(page).getByRole("heading", { name: "Srijeda, 4. studenoga 2026." })).toBeVisible();
    await settle(page);
    await axe(page, info, "dnevnik-pristupa-dark");
    await setTheme(page, "light");
    await axe(page, info, "dnevnik-pristupa-light");
  });

  test("a log that cannot be read is not an empty log", async ({ page }) => {
    let failing = true;
    await log(page, () => failing ? UNAVAILABLE : { json: { days: [], next: null, continued: false } });
    await page.goto(LOG);
    const empty = main(page).getByText("Vaš rad još nitko nije otvorio.", { exact: false });
    await expect(main(page).getByText("Dnevnik trenutačno nije moguće učitati. To ne utječe na upisivanje pristupa.")).toBeVisible();
    await expect(empty).toHaveCount(0);
    failing = false;
    const retry = main(page).getByRole("button", { name: "Pokušaj ponovno" });
    await retry.click();
    await expect(empty).toBeVisible();
    await expect(retry).toHaveCount(0);
  });
});
