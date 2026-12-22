// The system revision test creates a fresh assignment and code over the API.
// Here both roles use the mobile UI and share only the displayed enrolment code
// and the synthetic server's record of the published assignment.
import { NOTICE_TEMPLATE_VERSION } from "../../../src/components/student/obavijest/notice-fingerprint";
import { expect, installDefaultRoutes, test } from "./fixtures/test";

const course = { id: "6b1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e11", name: "Ogledni vrtovi", academicYear: "2026/2027", aiPolicy: "partially_allowed" };
const id = "6b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const title = "Usporedba dvaju vrtova";
const instructions = "Zabilježite količinu padalina u oba vrta.";
const code = "A1B2-C3D4-E5F6-0789";
const session = (role: "teacher" | "student") => ({
  roles: [role], institution: { slug: "izm", displayName: "Ogledni fakultet" },
  displayName: null, journalScope: "a".repeat(64), sessionTag: "b".repeat(64),
});

test("mobile handoff: a teacher publishes, issues a code and a student opens the same notice", async ({ page: teacher, browser, baseURL }) => {
  await teacher.setViewportSize({ width: 390, height: 844 });
  let assignment: { title: string; instructions: string; dueAt: string; opensAt: string; workType: string; aiPolicy: string; aiPurposes: string[] } | undefined;
  const endpoint = `**/api/v1/institution/courses/${course.id}`;
  await teacher.route("**/api/v1/me", r => r.fulfill({ json: session("teacher") }));
  await teacher.route("**/api/v1/teacher/courses", r => r.fulfill({ json: { courses: [{ ...course, assignments: assignment ? [{
    id, title: assignment.title, dueAt: assignment.dueAt, opensAt: assignment.opensAt, workType: assignment.workType, currentVersion: 1, enrolledStudents: 0,
  }] : [] }] } }));
  await teacher.route(`**/api/v1/courses/${course.id}/team/view`, r => r.fulfill({ json: {
    role: "holder", holderId: "6b3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31", assistants: [], students: [], groups: [],
  } }));
  await teacher.route(`**/api/v1/courses/${course.id}/team`, r => r.fulfill({ json: { holderId: "6b3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31", assistantIds: [] } }));
  await teacher.route(endpoint + "/groups", r => r.fulfill({ json: { groups: [] } }));
  await teacher.route(endpoint + "/assignments", r => {
    expect(assignment).toBeUndefined();
    assignment = r.request().postDataJSON();
    return r.fulfill({ status: 201, json: { id } });
  });
  await teacher.route(`**/api/v1/teacher/assignments/${id}/declaration-required`, r => r.fulfill({ json: { required: true, changedAt: null } }));
  await teacher.route(endpoint + "/enrollment-code", r => {
    expect(r.request().method()).toBe("POST");
    return r.fulfill({ json: { code } });
  });
  const path = "/aplikacija/nastavnik/moji-kolegiji/" + course.id;
  await teacher.goto(path);
  await teacher.getByRole("link", { name: "Dodaj zadatak" }).click();
  await teacher.getByLabel("Naslov zadatka", { exact: true }).fill(title);
  await teacher.getByPlaceholder("Što student treba napraviti?").fill(instructions);
  await teacher.getByLabel("Otvaranje", { exact: true }).fill("10. 1. 2026. 10:00");
  await teacher.getByLabel("Rok", { exact: true }).fill("30. 1. 2099. 16:00");
  await teacher.setViewportSize({ width: 844, height: 390 });
  await expect(teacher.getByLabel("Naslov zadatka", { exact: true })).toHaveValue(title);
  await teacher.setViewportSize({ width: 390, height: 844 });
  await teacher.getByRole("button", { name: "Pregled i objava" }).click();
  await expect(teacher.getByTestId("assignment-sample")).toContainText(instructions);
  expect(assignment).toBeUndefined();
  await teacher.getByRole("button", { name: "Objavi zadatak" }).click();
  await expect(teacher).toHaveURL("/aplikacija/nastavnik/moji-kolegiji");
  expect(assignment).toMatchObject({ title, instructions, dueAt: "2099-01-30T15:00:00.000Z" });
  await teacher.getByRole("link", { name: /^Ogledni vrtovi/ }).click();
  await teacher.getByText("Više za kolegij", { exact: true }).click();
  await teacher.getByRole("button", { name: "Novi kod za upis: " + course.name }).click();
  await teacher.getByRole("dialog", { name: "Izdati novi kod za upis?" }).getByRole("button", { name: "Izdaj novi kod" }).click();
  const shown = teacher.getByLabel("Kod za upis", { exact: true });
  await expect(shown).toHaveText(code);
  expect(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const student = await browser.newPage({ baseURL: baseURL!, serviceWorkers: "block", viewport: { width: 360, height: 740 } });
  try {
    await installDefaultRoutes(student);
    await student.addInitScript(() => localStorage.setItem("ductura.home.v1", JSON.stringify({ intro: "done" })));
    await student.route("**/api/v1/me", r => r.fulfill({ json: session("student") }));
    await student.route("**/api/v1/student/enrollments", r => {
      if (r.request().method() === "GET") return r.fulfill({ json: { enrollments: [] } });
      expect(r.request().postDataJSON()).toEqual({ code: code.replaceAll("-", "") });
      return r.fulfill({ json: { outcome: "enrolled", courseId: course.id } });
    });
    await student.route("**/api/v1/student/assignments", r => r.fulfill({ json: { courses: [{
      id: course.id, name: course.name, assignments: [{ id, title: assignment!.title, dueAt: assignment!.dueAt, noticeFirst: true }],
    }] } }));
    await student.route(`**/api/v1/student/assignments/${id}/notice`, r => {
      const { title, instructions, opensAt, dueAt, workType, aiPolicy, aiPurposes } = assignment!;
      return r.fulfill({ json: { assignmentId: id, versionNo: 1, templateVersion: NOTICE_TEMPLATE_VERSION,
        title, instructions, opensAt, dueAt, workType, aiPolicy, aiPurposes, evidenceProfile: "basic",
        wordMin: null, wordMax: null, readAt: null, acknowledgedAt: null } });
    });
    await student.goto("/aplikacija/student/upis-u-kolegij");
    await student.getByLabel("Kod kolegija").fill(await shown.innerText());
    await student.getByRole("button", { name: "Upiši", exact: true }).click();
    await expect(student).toHaveURL("/aplikacija/student/zadatak/" + id);
    await expect(student.getByRole("heading", { name: title })).toBeVisible();
    await expect(student.getByText(instructions, { exact: true })).toBeVisible();
    expect(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await student.close();
  }
});
