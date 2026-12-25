import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

// HOST-S5: "Moji radovi", the access log and the replay in the host, with an invented /api/v1.
const ID = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e5f6";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e";
const TITLE = "Ogledni esej o pčelarstvu";

async function student(page: Page, workState: "not_started" | "in_progress" | "submitted") {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: TITLE, dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState }] },
  }));
}

test("Moji radovi lists the work, linked under the same base", async ({ page }) => {
  await student(page, "in_progress");
  await page.goto("/aplikacija/student/moji-radovi");
  await expect(page.getByRole("heading", { name: "Moji radovi" })).toBeVisible();
  await expect(page.getByText(TITLE).first()).toBeVisible();
  await expect(page.locator(`a[href="/aplikacija/student/radni-prostor/${ID}"]`)).toBeVisible();
});

test("the access log of a work in progress reads as unavailable, never an empty log", async ({ page }) => {
  await student(page, "in_progress");
  await page.goto(`/aplikacija/student/radni-prostor/${ID}/dnevnik-pristupa`);
  await expect(page.getByRole("heading", { name: "Tko je otvorio Vaš rad" })).toBeVisible();
  await expect(page.getByText("Dnevnik trenutačno nije moguće učitati.", { exact: false })).toBeVisible();
});

// OC-84: from the replay of a draft to who opened it, by keyboard, on a narrow screen; nothing is opened or written for it.
test("a draft's replay leads to who opened the work", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await student(page, "in_progress");
  await page.route("**/api/v1/student/works", route => route.fulfill({ json: { works: [DRAFT] } }));
  await page.route("**/api/v1/evidence/replay", route => route.fulfill({ status: 503, json: { code: "unavailable" } }));
  await page.route(`**/api/v1/works/${DRAFT.workId}/access*`, route => route.fulfill({ json: { days: [{ date: "2026-11-10", entries: [
    { id: "5b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01", at: "2026-11-10T13:10:00.000Z", role: "mentor", surface: "replay", reader: null },
  ] }], next: null, continued: false } }));
  const mutations: string[] = [];
  page.on("request", r => { if (r.method() !== "GET" && !r.url().endsWith("/evidence/replay")) mutations.push(r.url()); });
  await page.goto(`/aplikacija/student/radni-prostor/${ID}/reprodukcija`);
  const link = page.getByRole("link", { name: "Tko je otvorio Vaš rad" });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Tko je otvorio Vaš rad" })).toBeVisible();
  await expect(page.locator(".access-log__row")).toContainText("Mentor");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(mutations.filter(url => !url.includes("/client-errors"))).toEqual([]);
});

test("the replay of a work not started says so", async ({ page }) => {
  await student(page, "not_started");
  await page.goto(`/aplikacija/student/radni-prostor/${ID}/reprodukcija`);
  await expect(page.getByRole("heading", { name: "Reprodukcija rada" })).toBeVisible();
  await expect(page.getByText("Rad još nije započet, pa nema reprodukcije.")).toBeVisible();
});

test("a submitted work whose receipt fails to read shows the replay as unavailable", async ({ page }) => {
  await student(page, "submitted");
  await page.route(`**/api/v1/student/assignments/${ID}/submission`, (route) => route.fulfill({
    status: 500, json: { code: "internal" },
  }));
  await page.goto(`/aplikacija/student/radni-prostor/${ID}/reprodukcija`);
  await expect(page.getByText("Reprodukcija se trenutačno ne može učitati.")).toBeVisible();
});

test("a 401 sends the student to AAI@EduHr, back to the access log", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ status: 401, json: { code: "unauthorized" } }));
  await page.route("**/api/v1/student/**", (route) => route.fulfill({ status: 401, json: { code: "unauthorized" } }));
  await page.route("**/api/v1/auth/login**", (route) => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: '<!doctype html><html lang="hr"><title>AAI@EduHr</title><p>Lažni AAI@EduHr</p></html>',
  }));
  await page.goto(`/aplikacija/student/radni-prostor/${ID}/dnevnik-pristupa`);
  await expect(page).toHaveURL(/\/api\/v1\/auth\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(`/aplikacija/student/radni-prostor/${ID}/dnevnik-pristupa`);
});

const DRAFT = {
  workId: "77777777-e555-4163-a561-1928b3a05161", assignmentId: ID, assignmentTitle: TITLE,
  courseId: COURSE, courseName: "Ogledni kolegij", academicYear: "2026/2027",
  dueAt: "2099-12-15T22:59:00.000Z", state: "in_progress", revision: 1, submittedAt: null, language: "hr",
};

test("a draft reads the student's own history, never a document named in the URL", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await student(page, "in_progress");
  await page.route("**/api/v1/student/works", route => route.fulfill({ json: { works: [DRAFT] } }));
  const posted: unknown[] = [];
  await page.route("**/api/v1/evidence/replay", route => {
    posted.push(route.request().postDataJSON());
    return route.fulfill({ status: 404, json: { code: "not_found" } });
  });
  const mutations: string[] = [];
  page.on("request", r => {
    if (r.method() === "POST" && /\/(?:evidence\/open|start|commit)$/.test(r.url())) mutations.push(r.url());
  });
  await page.goto(`/aplikacija/student/radni-prostor/${ID}/reprodukcija?documentId=${COURSE}`);
  await expect.poll(() => posted.length).toBeGreaterThan(0);
  expect(posted).toEqual([ { documentId: DRAFT.workId, from: 0 } ]);
  expect(mutations).toEqual([]);
});

for (const [label, works] of [
  ["ambiguous", [DRAFT, { ...DRAFT, workId: COURSE }]],
  ["foreign", [{ ...DRAFT, assignmentId: COURSE }]],
  ["changed notice", [{ ...DRAFT, noticeChangedSinceSeen: true }]],
  ["now submitted", [{ ...DRAFT, state: "submitted", submittedAt: "2026-03-10T12:00:00.000Z" }]],
] as const) {
  test(`replay refuses a draft with a ${label} work response`, async ({ page }) => {
    await student(page, "in_progress");
    let requested = false;
    await page.route("**/api/v1/student/works", route => route.fulfill({ json: { works } }));
    await page.route("**/api/v1/evidence/replay", route => { requested = true; return route.abort(); });
    await page.goto(`/aplikacija/student/radni-prostor/${ID}/reprodukcija`);
    await expect(page.getByText("Reprodukcija se trenutačno ne može učitati.")).toBeVisible();
    expect(requested).toBe(false);
  });
}
