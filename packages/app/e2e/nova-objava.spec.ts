// NF-N-OBJAVA-WEB: the teacher's "Nova objava" on the course and group page (target, title, text, preview, send) and
// the student's announcements on the course page and in the bell, over a fake institution server (page.route).
// The list changes only after the server's 201; a signed-out answer keeps the text; axe finds nothing at 390 and 1280
// px. Invented people, courses and text only.
import AxeBuilder from "@axe-core/playwright";

import { BLOCKING, settle, WCAG_TAGS } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61";
const G1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const G2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d82";
const AUTHOR = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d90";
const A1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0da1";
const A2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0da2";
const NAME = "Ogledni kolegij objava";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const announcement = (announcementId: string, title: string, groupId: string | null = null) => ({
  announcementId, groupId, title, body: `Tekst: ${title}`, authorId: AUTHOR, correctsId: null, createdAt: "2026-12-01T09:00:00.000Z",
});

// The preview unfolds with a 300 ms fade; axe must read the colours the screen keeps, not mid-fade ones.
async function axe(page: Page) {
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

type Server = { posts: unknown[]; stored: ReturnType<typeof announcement>[]; postStatus: number };

async function teacher(page: Page): Promise<Server> {
  const server: Server = { posts: [], stored: [announcement(A1, "Raniji naslov")], postStatus: 201 };
  await page.route("**/api/v1/teacher/assignments/**", (route) => route.fulfill(json({ code: "not_found" }, 404)));
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me({ roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }))));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [{ id: COURSE, name: NAME, academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [] }] })));
  await page.route(`**/api/v1/teacher/courses/${COURSE}/students`, (route) => route.fulfill(json({ students: [
    { studentId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0db1", givenName: "Ana", familyName: "Šarić", groupName: "Grupa A", assignments: [] },
  ] })));
  await page.route(`**/api/v1/institution/courses/${COURSE}/groups`, (route) => route.fulfill(json({ groups: [
    { id: G2, name: "Grupa B", teachers: [], students: 0 }, { id: G1, name: "Grupa A", teachers: [], students: 0 },
  ] })));
  await page.route(`**/api/v1/teacher/courses/${COURSE}/announcements**`, async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { title: string; body: string; groupId?: string | null };
      server.posts.push(body);
      if (server.postStatus !== 201) return route.fulfill(json({ error: "x" }, server.postStatus));
      const made = { ...announcement(A2, body.title, body.groupId ?? null), body: body.body };
      server.stored.unshift(made);
      return route.fulfill(json({ announcement: made }, 201));
    }
    return route.fulfill(json({ courseId: COURSE, announcements: server.stored, nextBefore: null }));
  });
  return server;
}

test("teacher: new announcement for a group, preview, send; the list shows it only after the server's answer", async ({ page }) => {
  const server = await teacher(page);
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${COURSE}/popis-studenata`);
  await expect(page.getByRole("heading", { level: 3, name: "Raniji naslov" })).toBeVisible();
  expect(await axe(page)).toEqual([]);

  await page.getByRole("link", { name: "Nova objava" }).click();
  await expect(page.getByRole("combobox", { name: "Kome se šalje" }).locator("option")).toHaveText(["Cijeli kolegij", "Grupa A", "Grupa B"]);
  await page.getByRole("combobox", { name: "Kome se šalje" }).selectOption({ label: "Grupa B" });
  await page.getByRole("button", { name: "Pregled" }).click();
  await expect(page.getByText("Upišite naslov objave.")).toBeVisible();
  await page.getByLabel("Naslov", { exact: true }).fill("Promjena termina");
  await page.getByLabel("Tekst objave", { exact: true }).fill("Predavanje je u srijedu.");
  await page.getByRole("button", { name: "Pregled" }).click();
  await expect(page.getByTestId("objava-pregled")).toContainText("Šalje se: Grupa B");
  expect(server.posts).toEqual([]);
  expect(await axe(page)).toEqual([]);

  await page.getByRole("button", { name: "Objavi", exact: true }).click();
  await expect(page.getByTestId("objava-poruka")).toContainText("Objava je poslana.");
  expect(server.posts).toEqual([{ title: "Promjena termina", body: "Predavanje je u srijedu.", groupId: G2, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  await expect(page.getByRole("heading", { level: 3, name: "Promjena termina" })).toBeVisible();
  await expect(page.getByTestId("objava")).toHaveCount(2);
  await expect(page.getByTestId("objava-obrazac")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Nova objava" })).toBeFocused();
  expect(await axe(page)).toEqual([]);
});

test("teacher: a refused post is said and not shown as sent; the text stays for another try", async ({ page }) => {
  const server = await teacher(page);
  server.postStatus = 403;
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${COURSE}/popis-studenata`);
  await page.getByRole("link", { name: "Nova objava" }).click();
  await page.getByLabel("Naslov", { exact: true }).fill("Naslov");
  await page.getByLabel("Tekst objave", { exact: true }).fill("Tekst");
  await page.getByRole("button", { name: "Pregled" }).click();
  await page.getByRole("button", { name: "Objavi", exact: true }).click();
  await expect(page.getByTestId("objava-poruka")).toContainText("nemate pravo objavljivati");
  await expect(page.getByTestId("objava-poruka")).not.toContainText("Objava je poslana.");
  await expect(page.getByTestId("objava")).toHaveCount(1);
  await expect(page.getByTestId("objava-pregled-tekst")).toHaveText("Tekst");
});

test("teacher: on the group's page the announcement is for that group only", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 659 });
  const server = await teacher(page);
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${COURSE}/grupe/${encodeURIComponent("Grupa A")}`);
  await page.getByRole("button", { name: "Nova objava" }).click();
  const dialog = page.getByRole("dialog");
  for (const field of ["Naslov", "Tekst objave"]) {
    const control = dialog.getByLabel(field, { exact: true });
    expect(await control.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  }
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await dialog.locator("header").evaluate(el => el.getBoundingClientRect().right
    - el.nextElementSibling!.getBoundingClientRect().right)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId("objava-cilj")).toHaveText("Grupa A");
  await expect(page.getByRole("combobox", { name: "Kome se šalje" })).toHaveCount(0);
  await page.getByLabel("Naslov", { exact: true }).fill("Za grupu A");
  await page.getByLabel("Tekst objave", { exact: true }).fill("Samo za vas.");
  await page.getByRole("button", { name: "Pregled" }).click();
  await page.getByRole("button", { name: "Objavi", exact: true }).click();
  await expect(page.getByTestId("objava-poruka")).toContainText("Objava je poslana.");
  expect(server.posts).toEqual([{ title: "Za grupu A", body: "Samo za vas.", groupId: G1, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  expect(await axe(page)).toEqual([]);
});

for (const [width, height] of [[390, 800], [1280, 900]] as const) {
  test(`teacher: the form and the preview have no axe findings at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await teacher(page);
    await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${COURSE}/popis-studenata`);
    await page.getByRole("link", { name: "Nova objava" }).click();
    expect(await axe(page)).toEqual([]);
    await page.getByLabel("Naslov", { exact: true }).fill("Naslov");
    await page.getByLabel("Tekst objave", { exact: true }).fill("Tekst");
    await page.getByRole("button", { name: "Pregled" }).click();
    expect(await axe(page)).toEqual([]);
  });
}

async function student(page: Page, announcements: unknown[] | number) {
  const ROW = "00000000-0000-4000-8000-000000004101";
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }))));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill(json({ courses: [] })));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill(json({ assignments: [] })));
  await page.route("**/api/v1/student/assignment-submissions", (route) => route.fulfill(json({ assignments: [] })));
  await page.route("**/api/v1/student/enrollments", (route) => route.fulfill(json({ enrollments: [{ courseId: COURSE, courseName: NAME, academicYear: "2026/2027", group: null, enrolledAt: "2026-10-01T08:00:00.000Z" }] })));
  await page.route(`**/api/v1/student/courses/${COURSE}`, (route) => route.fulfill(json({
    course: { courseId: COURSE, name: NAME, academicYear: "2026/2027", ects: null, semester: null, status: null, holder: null, hours: [], links: { syllabus: null, merlin: null, studomat: null, examTerms: null }, source: null, retrievedAt: null },
    assignments: [], passingRules: null,
  })));
  await page.route(`**/api/v1/student/courses/${COURSE}/announcements**`, (route) => (typeof announcements === "number"
    ? route.fulfill(json({ error: "x" }, announcements))
    : route.fulfill(json({ courseId: COURSE, announcements, nextBefore: null }))));
  const empty = { notifications: [], nextBefore: null };
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill(json(empty)));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill(json(empty)));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill(json(empty)));
  await page.route("**/api/v1/notifications/work-events", (route) => route.fulfill(json({ error: "forbidden" }, 403)));
  await page.route("**/api/v1/notifications/muted-kinds/all", (route) => route.fulfill(json({ kinds: [] })));
  await page.route("**/api/v1/notifications/course-announcements", (route) => route.fulfill(json({ notifications: [{
    id: ROW, kind: "course_announcement", targetId: A1, courseId: COURSE, createdAt: new Date().toISOString().replace(/\.\d+Z$/, ".000Z"), readAt: null, archivedAt: null, snoozedUntil: null,
  }], nextBefore: null })));
}

test("student: the course page lists the announcements, the bell has the line and leads to the course", async ({ page }) => {
  await student(page, [announcement(A1, "Promjena termina"), announcement(A2, "Samo za grupu", G1)]);
  await page.goto(`/aplikacija/student/moji-kolegiji/${COURSE}`);
  await expect(page.getByRole("heading", { level: 2, name: "Obavijesti kolegija" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Promjena termina" })).toBeVisible();
  await expect(page.getByTestId("objava")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Nova objava" })).toHaveCount(0);
  expect(await axe(page)).toEqual([]);

  await page.getByRole("button", { name: "Obavijesti, nepročitanih: 1" }).click();
  const link = page.getByRole("link", { name: /Nova obavijest kolegija/ });
  await expect(link).toHaveAttribute("href", `/aplikacija/student/moji-kolegiji/${COURSE}#objava-${A1}`);
  expect(await axe(page)).toEqual([]);
  await link.click();
  await expect(page.getByRole("heading", { name: "Promjena termina" })).toBeInViewport();
});

test("student: a failed read says unavailable, never that there are none", async ({ page }) => {
  await student(page, 503);
  await page.goto(`/aplikacija/student/moji-kolegiji/${COURSE}`);
  await expect(page.getByText("Obavijesti kolegija trenutačno nisu dostupne. To ne znači da ih nema.")).toBeVisible();
  await expect(page.getByText("još nije objavio obavijest")).toHaveCount(0);
  await expect(page.getByTestId("objave-popis").getByRole("button", { name: "Pokušaj ponovno" })).toBeVisible();
});

for (const width of [320, 390]) {
  test(`student: the bell opens an older announcement at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await student(page, []);
    await page.route(`**/api/v1/student/courses/${COURSE}/announcements**`, route => {
      const older = new URL(route.request().url()).searchParams.get("before") === A2;
      return route.fulfill(json({
        courseId: COURSE, announcements: [older ? announcement(A1, "Promjena termina") : announcement(A2, "Druga obavijest")],
        nextBefore: older ? null : A2,
      }));
    });
    await page.goto("/aplikacija/student/moji-zadaci");
    await page.getByRole("button", { name: "Obavijesti, nepročitanih: 1" }).click();
    const link = page.getByRole("link", { name: /Nova obavijest kolegija/ });
    await expect(link).toHaveAttribute("href", `/aplikacija/student/moji-kolegiji/${COURSE}#objava-${A1}`);
    await link.click();
    const heading = page.getByRole("heading", { name: "Promjena termina" });
    await expect(heading).toBeInViewport();
    await expect(heading).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
