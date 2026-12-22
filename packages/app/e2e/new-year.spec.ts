// NF-A-NOVA-GODINA-WEB: /ustanova/nova-godina over a fake institution server (page.route).
// Four steps (year, courses of the year before, the courses teachers opened, confirmation); nothing is written
// before the last step; 403 is said plainly. Invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const A = "a2071000-0000-4000-8000-000000000001";
const B = "a2071000-0000-4000-8000-000000000002";
const O = "b2071000-0000-4000-8000-000000000001";
const pc = (id: string, name: string, action: string) => ({ sourceCourseId: id, name, aiPolicy: "prohibited", holderId: O, groups: ["Grupa 1"], action, courseId: action === "create" ? null : O });
const PREVIEW = { academicYear: "2027/2028", sourceYear: "2026/2027", courses: [pc(A, "Ogledni seminar", "create"), pc(B, "Ogledna vježba", "exists")], settings: { facultyRules: [], milestoneTemplate: null, workTemplates: [] } };
const OPENING = { courseId: O, name: "Nastavnikov ogledni kolegij", academicYear: "2027/2028", aiPolicy: "prohibited", openedBy: O, openedAt: "2027-10-01T10:00:00.000Z", state: "pending", resolvedAt: null, mergedInto: null, similarCourseId: null };
const FORBIDDEN = { error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 };

type Fake = { posts: unknown[]; deny?: boolean; failPreview?: boolean };
async function fakeServer(page: Page, role: string, fake: Fake) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/admin/academic-years", (route) => route.fulfill({ json: { years: ["2026/2027", "2025/2026"] } }));
  await page.route("**/api/v1/institution/admin/year-openings/preview", (route) =>
    fake.failPreview ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: PREVIEW }));
  await page.route("**/api/v1/institution/admin/course-openings", (route) => route.fulfill({ json: { courses: [OPENING], truncated: false } }));
  await page.route("**/api/v1/institution/admin/year-openings", (route) => {
    fake.posts.push(JSON.parse(route.request().postData() ?? "null"));
    return fake.deny ? route.fulfill({ status: 403, json: FORBIDDEN }) : route.fulfill({ json: { academicYear: "2027/2028", courses: [{ sourceCourseId: A, courseId: O }] } });
  });
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");

test("main flow: year, courses, teachers' opened courses, confirmation; each step has no axe findings", async ({ page }) => {
  const fake: Fake = { posts: [] };
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/nova-godina");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nova akademska godina");
  await expect(page.getByText("Korak 1 od 4: Godina")).toBeVisible();
  await expect(page.getByLabel("Nova akademska godina")).toHaveValue("2027/2028");
  expect(await serious(page)).toEqual([]);

  await page.getByRole("button", { name: "Dalje" }).click();
  await expect(page.getByText("Korak 2 od 4")).toBeVisible();
  await expect(page.getByRole("row", { name: /Ogledna vježba/ })).toContainText("Već postoji u novoj godini");
  await expect(page.getByLabel("Prenesi kolegij Ogledna vježba")).toHaveCount(0);
  await page.getByRole("button", { name: "Dalje" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "barem jedan kolegij" })).toBeVisible();
  await page.getByLabel("Prenesi kolegij Ogledni seminar").check();
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Dalje" }).click();

  await expect(page.getByText("Korak 3 od 4")).toBeVisible();
  await expect(page.getByRole("row", { name: /Nastavnikov ogledni kolegij/ })).toContainText("Čeka odluku");
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Dalje" }).click();

  await expect(page.getByText("Korak 4 od 4")).toBeVisible();
  expect(fake.posts).toEqual([]);
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Otvori godinu" }).click();
  await expect(page.getByText("Akademska godina 2027/2028 je otvorena")).toBeVisible();
  expect(fake.posts).toEqual([{ academicYear: "2027/2028", sourceCourseIds: [A] }]);
});

test("a failed preview is an error, not an empty list", async ({ page }) => {
  await fakeServer(page, "institution_admin", { posts: [], failPreview: true });
  await page.goto("/aplikacija/ustanova/nova-godina");
  await page.getByRole("button", { name: "Dalje" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "trenutačno nisu dostupni" })).toBeVisible();
  await expect(page.getByText("nema kolegija koje")).toHaveCount(0);
});

test("a 403 on the confirmation is shown plainly, not as an opened year", async ({ page }) => {
  await fakeServer(page, "institution_admin", { posts: [], deny: true });
  await page.goto("/aplikacija/ustanova/nova-godina");
  await page.getByRole("button", { name: "Dalje" }).click();
  await page.getByLabel("Prenesi kolegij Ogledni seminar").check();
  await page.getByRole("button", { name: "Dalje" }).click();
  await page.getByRole("button", { name: "Dalje" }).click();
  await page.getByRole("button", { name: "Otvori godinu" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Godinu može otvoriti samo administrator" })).toBeVisible();
  await expect(page.getByText("je otvorena")).toHaveCount(0);
});
