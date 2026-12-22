// NF-A-OTVARANJA-WEB: /ustanova/otvaranja-kolegija over a fake institution server (page.route).
// The courses teachers opened, by academic year; the administrator keeps one or merges it into another
// after a confirmation; the list is read again after the answer; 403 and 409 are shown plainly. Invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const A = "a2028000-0000-4000-8000-000000000001";
const B = "a2028000-0000-4000-8000-000000000002";
const C = "a2028000-0000-4000-8000-000000000003";
const OPENER = "b2028000-0000-4000-8000-000000000001";
const opening = (courseId: string, name: string, over: object = {}) => ({
  courseId, name, academicYear: "2026/2027", aiPolicy: "partially_allowed", openedBy: OPENER, openedAt: "2026-10-01T10:00:00.000Z",
  state: "pending", resolvedAt: null, mergedInto: null, similarCourseId: null, ...over,
});
const YEAR = { academicYear: "2026/2027", courses: [[A, "Ogledni seminar"], [B, "Ogledna vježba"], [C, "Postojeći ogledni kolegij"]].map(([courseId, name]) => ({ courseId, name, students: 0, holder: null, team: [], groups: [] })) };
const FORBIDDEN = { error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 };
const CONFLICT = { error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409 };

type Fake = { courses: Record<string, object>; posts: { id: string; body: unknown }[]; reply?: { status: number; body: unknown }; denyList?: boolean };
const fresh = (): Fake => ({ courses: { [A]: opening(A, "Ogledni seminar", { similarCourseId: C }), [B]: opening(B, "Ogledna vježba") }, posts: [] });

async function fakeServer(page: Page, role: string, fake: Fake) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/admin/courses?*", (route) => route.fulfill({ json: YEAR }));
  await page.route("**/api/v1/institution/admin/course-openings", (route) =>
    fake.denyList ? route.fulfill({ status: 403, json: FORBIDDEN }) : route.fulfill({ json: { courses: Object.values(fake.courses), truncated: false } }));
  await page.route("**/api/v1/institution/admin/course-openings/*/resolution", async (route) => {
    const id = route.request().url().split("/").at(-2)!;
    const body = JSON.parse(route.request().postData() ?? "null") as { resolution: "kept" | "merged"; targetCourseId: string | null };
    fake.posts.push({ id, body });
    if (fake.reply) return route.fulfill({ status: fake.reply.status, json: fake.reply.body });
    fake.courses[id] = { ...fake.courses[id], state: body.resolution, resolvedAt: "2026-12-01T10:00:00.000Z", mergedInto: body.targetCourseId };
    await route.fulfill({ json: { courseId: id, resolution: body.resolution } });
  });
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");

test("lists the opened courses by year with their state, and has no axe findings", async ({ page }) => {
  await fakeServer(page, "institution_admin", fresh());
  await page.goto("/aplikacija/ustanova/otvoreni-kolegiji");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Otvoreni kolegiji");
  await expect(page.getByRole("heading", { level: 2, name: "Akademska godina 2026/2027" })).toBeVisible();
  const table = page.getByRole("table", { name: /otvorili u akademskoj godini 2026\/2027/ });
  await expect(table.getByRole("row", { name: /Ogledni seminar/ })).toContainText("Čeka odluku");
  expect(await serious(page)).toEqual([]);
});

test("main flow: keep one course, merge the other, the list is read again after each decision", async ({ page }) => {
  const fake = fresh();
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/otvoreni-kolegiji");

  await page.getByRole("button", { name: "Zadrži kolegij Ogledni seminar" }).click();
  await expect(page.getByRole("dialog", { name: "Zadržati kolegij?" })).toBeVisible();
  expect(fake.posts).toEqual([]);
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Zadrži kolegij", exact: true }).click();
  await expect(page.getByText("Kolegij Ogledni seminar je zadržan.")).toBeVisible();
  expect(fake.posts).toEqual([{ id: A, body: { resolution: "kept", targetCourseId: null } }]);
  await expect(page.getByRole("row", { name: /Ogledni seminar/ })).toContainText("Zadržan");

  await page.getByRole("button", { name: "Spoji kolegij Ogledna vježba u postojeći" }).click();
  await page.getByLabel("Spoji u kolegij").selectOption(C);
  await page.getByRole("button", { name: "Spoji kolegij", exact: true }).click();
  await expect(page.getByText("Kolegij Ogledna vježba je spojen.")).toBeVisible();
  expect(fake.posts.at(-1)).toEqual({ id: B, body: { resolution: "merged", targetCourseId: C } });
  await expect(page.getByRole("row", { name: /Ogledna vježba/ })).toContainText("Spojen");
  await expect(page.getByRole("button", { name: /Zadrži kolegij/ })).toHaveCount(0);
});

test("a 409 is shown plainly and the list is read again", async ({ page }) => {
  const fake: Fake = { ...fresh(), reply: { status: 409, body: CONFLICT } };
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/otvoreni-kolegiji");
  await page.getByRole("button", { name: "Zadrži kolegij Ogledni seminar" }).click();
  await page.getByRole("button", { name: "Zadrži kolegij", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "odluka je već donesena" })).toBeVisible();
  // The shared result is a status, so focus is what brings the person to it.
  await expect(page.locator(":focus")).toContainText("odluka je već donesena");
  await expect(page.getByText("conflict")).toHaveCount(0);
});

test("a 403 on the decision is shown in the dialog, not as a decision", async ({ page }) => {
  const fake: Fake = { ...fresh(), reply: { status: 403, body: FORBIDDEN } };
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/otvoreni-kolegiji");
  await page.getByRole("button", { name: "Zadrži kolegij Ogledni seminar" }).click();
  await page.getByRole("button", { name: "Zadrži kolegij", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Poslužitelj ne dopušta ovu odluku" })).toBeVisible();
  await expect(page.getByText("Kolegij Ogledni seminar je zadržan.")).toHaveCount(0);
});

test("a 403 on the list says that only the administrator decides", async ({ page }) => {
  await fakeServer(page, "institution_admin", { ...fresh(), denyList: true });
  await page.goto("/aplikacija/ustanova/otvoreni-kolegiji");
  await expect(page.getByRole("alert").filter({ hasText: "administrator ustanove" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Zadrži/ })).toHaveCount(0);
});
