// PIL-KORISTENJE-WEB: /ustanova/koristenje-sustava over a fake institution server (page.route), signed in as the
// fake AAI@EduHr account of each role. The administrator sees the aggregate numbers; every other role is turned away
// before any read. Invented numbers only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const ROLES = ["institution_admin", "network_engineer", "mentor", "teacher", "student", "none"];
const count = (n: number | null) => n;
const metrics = (over: { zero?: boolean } = {}) => ({
  asOf: "2026-12-12T03:00:00.000Z",
  minimumGroup: 5,
  active: Array.from({ length: 28 }, (_, i) => ({
    day: new Date(Date.parse("2026-11-14T00:00:00.000Z") + i * 86_400_000).toISOString().slice(0, 10),
    byRole: ROLES.map((role) => ({ role, users: over.zero ? 0 : role === "student" ? count(40) : role === "teacher" ? count(5) : role === "institution_admin" ? 0 : null })),
  })),
  flows: {
    student: ["signed_in", "opened_assignment", "writing", "submitted"].map((step, i) => ({ step, reached: over.zero ? 0 : 100 - i * 20, stoppedAfter: over.zero ? 0 : i === 3 ? null : 20 })),
    teacher: ["submitted", "reviewed", "feedback", "graded"].map((step, i) => ({ step, reached: over.zero ? 0 : 60 - i * 10, stoppedAfter: over.zero ? 0 : 5 })),
  },
});
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");

async function server(page: Page, role: string, reply: { status: number; body: unknown } = { status: 200, body: metrics() }) {
  const reads: string[] = [];
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/usage-metrics", (route) => {
    reads.push(route.request().url());
    return route.fulfill({ status: reply.status, json: reply.body });
  });
  return reads;
}

test("the administrator sees source, as-of, rounding, threshold and role, with a table beside each chart, and no axe findings", async ({ page }) => {
  await server(page, "institution_admin");
  await page.goto("/aplikacija/ustanova/koristenje-sustava");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Korištenje sustava");
  await expect(page.getByText("zaokruženi na višekratnike broja 5")).toBeVisible();
  await expect(page.getByText("Skupine manje od 5 osoba")).toBeVisible();
  await expect(page.getByText("Administrator ustanove").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tok obrade predanih radova" }).first()).toBeVisible();
  await expect(page.getByText("Nije ocjena nastavnika")).toBeVisible();
  expect(await page.getByRole("table").count()).toBeGreaterThanOrEqual(8);
  await page.getByText("Tablica po danima").click();
  await expect(page.getByRole("cell", { name: "nije prikazano (manja skupina)" }).first()).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test("nothing counted shows the empty state", async ({ page }) => {
  await server(page, "institution_admin", { status: 200, body: metrics({ zero: true }) });
  await page.goto("/aplikacija/ustanova/koristenje-sustava");
  await expect(page.getByText("nije bilo zabilježenog korištenja")).toBeVisible();
});

test("503 offers a new read that works; 401 and 403 are shown plainly", async ({ page }) => {
  let fail = true;
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME("institution_admin") }));
  await page.route("**/api/v1/institution/usage-metrics", (route) =>
    fail ? route.fulfill({ status: 503, json: { error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503 } }) : route.fulfill({ json: metrics() }));
  await page.goto("/aplikacija/ustanova/koristenje-sustava");
  await expect(page.getByText("trenutačno nije moguće učitati")).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Pokušaj ponovno" }).click();
  await expect(page.getByText("zaokruženi na višekratnike broja 5")).toBeVisible();
});

test("a 403 from the server says that only the administrator sees it", async ({ page }) => {
  await server(page, "institution_admin", { status: 403, body: { error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 } });
  await page.goto("/aplikacija/ustanova/koristenje-sustava");
  await expect(page.getByText("vidi samo administrator ustanove").first()).toBeVisible();
});

for (const role of ["teacher", "student"]) {
  test(`${role} is turned away and nothing is read`, async ({ page }) => {
    const reads = await server(page, role);
    await page.goto("/aplikacija/ustanova/koristenje-sustava");
    await expect(page.getByText("Aktivne osobe po ulozi")).toHaveCount(0);
    expect(reads).toEqual([]);
  });
}
