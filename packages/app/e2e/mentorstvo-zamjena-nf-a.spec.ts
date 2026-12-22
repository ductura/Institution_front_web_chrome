// NF-A-MENTOR-ZAMJENA-WEB: the mentor proposes a temporary substitute on N-16, sees its state and ends it; the student sees
// who substitutes the mentor. The server is the contract's fake (fixtures/test.ts) with the substitution routes answered per
// test and kept as state. Axe in both themes. Every person, text and identifier is invented.
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { substitutionText as t } from "../src/host/teacher/mentorships/messages.hr";
import { me } from "./fixtures/me";

const TODAY = "2026-12-01T12:00:00+01:00";
const M1 = "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2b01";
const ASSIGNMENT = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e02";
const SUBSTITUTE = "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2b99";
const SUBSTITUTION = "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2bc1";
const WORKS = [{
  mentorshipId: M1, assignmentId: ASSIGNMENT, documentId: "izmisljeni-rad-a", student: { givenName: "Student", familyName: "A" }, title: "Ogledni rad o gradu",
  workType: "bachelor_thesis", workState: "in_progress",
}];
// Midnights in Zagreb (UTC+1 in winter), wherever the runner is: 1 February and, excluded, 1 March 2027.
const FROM = "2027-01-31T23:00:00.000Z";
const UNTIL = "2027-02-28T23:00:00.000Z";
const row = (part: string, status: string) => ({
  substitutionId: SUBSTITUTION, part, mentorshipId: M1, assignmentId: part === "substitute" ? ASSIGNMENT : null, studentId: null,
  workType: "bachelor_thesis", mentorId: "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2b98", mentorName: { givenName: "Marija", familyName: "Mentorić" },
  substituteId: SUBSTITUTE, substituteName: { givenName: "Petar", familyName: "Primjerni" },
  startsAt: FROM, endsAt: UNTIL, status,
  proposedAt: "2026-12-01T10:00:00.000Z", decidedAt: null, endedAt: null,
});

type Sent = { path: string; body: unknown };

async function serve(page: Page, role: "teacher" | "student", state: { rows: unknown[] }, answer: { propose: { status: number; json: unknown } }) {
  const sent: Sent[] = [];
  await page.clock.setFixedTime(new Date(TODAY));
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: [role], institution: { displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/teacher/mentorships", (route) => route.fulfill({ json: { works: WORKS } }));
  await page.route("**/api/v1/teacher/mentorship-requests", (route) => route.fulfill({ json: { requests: [] } }));
  await page.route("**/api/v1/mentorships/*/key-dates", (route) => route.fulfill({ json: { dates: [] } }));
  await page.route("**/api/v1/student/mentor-candidates", (route) => route.fulfill({ json: { candidates: [] } }));
  await page.route("**/api/v1/student/mentorship-requests", (route) => route.fulfill({ json: { requests: [] } }));
  await page.route("**/api/v1/mentor-substitutions", (route) => route.fulfill({ json: { substitutions: state.rows } }));
  await page.route("**/api/v1/mentorships/*/substitutions", (route) => {
    sent.push({ path: new URL(route.request().url()).pathname, body: JSON.parse(route.request().postData() as string) });
    if (answer.propose.status === 201) state.rows = [row("mentor", "pending")];
    return route.fulfill(answer.propose);
  });
  await page.route("**/api/v1/mentor-substitutions/*/end", (route) => {
    sent.push({ path: new URL(route.request().url()).pathname, body: null });
    state.rows = [row("mentor", "ended")];
    return route.fulfill({ json: { substitutionId: SUBSTITUTION, status: "ended" } });
  });
  return sent;
}


for (const width of [1280, 390]) {
  test(`the mentor proposes a substitute and ends it (${width} px)`, async ({ page }, info) => {
    const state = { rows: [] as unknown[] };
    const sent = await serve(page, "teacher", state, { propose: { status: 201, json: { substitutionId: SUBSTITUTION, status: "pending" } } });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/aplikacija/nastavnik/radovi-uz-mentora");
    await page.locator('button[aria-controls="zamjena"]').click();
    await expect(page.getByRole("heading", { name: t.title })).toBeVisible();
    await expect(page.getByText(t.mine.empty)).toBeVisible();
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `zamjena-mentora-${width}-${theme}`);
    }

    const form = page.getByTestId("substitution-form");
    await form.getByLabel(t.propose.mentorship).selectOption(M1);
    await form.getByLabel(t.propose.substitute).fill(SUBSTITUTE);
    await form.getByLabel(t.propose.from).fill("2027-02-01");
    await form.getByLabel(t.propose.to).fill("2027-02-28");
    await form.getByRole("button", { name: t.propose.button }).click();
    await expect(page.getByText(t.propose.proposed)).toBeVisible();
    const mine = page.getByTestId("substitution-mine");
    await expect(mine).toHaveCount(1);
    await expect(mine).toContainText("Student A: zamjenik Petar Primjerni");
    await expect(mine).toContainText(t.states.pending);
    await expect(mine).toContainText("1. 2. 2027. – 28. 2. 2027.");
    expect(sent).toEqual([{
      path: `/api/v1/mentorships/${M1}/substitutions`,
      body: { substituteId: SUBSTITUTE, startsAt: FROM, endsAt: UNTIL },
    }]);

    await mine.getByRole("button", { name: t.mine.endFor("Student A") }).click();
    await expect(page.getByText(t.mine.ended)).toBeVisible();
    await expect(mine).toContainText(t.states.ended);
    await expect(mine.getByRole("button")).toHaveCount(0);
    expect(sent[1]).toEqual({ path: `/api/v1/mentor-substitutions/${SUBSTITUTION}/end`, body: null });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("a refused proposal is said as refused and the draft stays", async ({ page }) => {
  const sent = await serve(page, "teacher", { rows: [] }, { propose: { status: 409, json: { error: "conflict", code: "conflict" } } });
  await page.goto("/aplikacija/nastavnik/radovi-uz-mentora");
  await page.locator('button[aria-controls="zamjena"]').click();
  const form = page.getByTestId("substitution-form");
  await form.getByLabel(t.propose.mentorship).selectOption(M1);
  await form.getByLabel(t.propose.substitute).fill(SUBSTITUTE);
  await form.getByLabel(t.propose.from).fill("2027-02-01");
  await form.getByLabel(t.propose.to).fill("2027-02-28");
  await form.getByRole("button", { name: t.propose.button }).click();
  await expect(page.getByRole("alert").filter({ hasText: t.propose.overlap })).toBeVisible();
  await expect(form.getByLabel(t.propose.substitute)).toHaveValue(SUBSTITUTE);
  expect(sent).toHaveLength(1);
});

test("the teacher who substitutes sees the work in substitution with its period", async ({ page }) => {
  await serve(page, "teacher", { rows: [row("substitute", "active")] }, { propose: { status: 500, json: {} } });
  await page.goto("/aplikacija/nastavnik/radovi-uz-mentora");
  await page.locator('button[aria-controls="zamjena"]').click();
  const held = page.getByTestId("substitution-held");
  await expect(held).toContainText("Završni rad, umjesto: Marija Mentorić");
  await expect(held).toContainText(t.substitute.period("1. 2. 2027. – 28. 2. 2027."));
  await expect(held).toContainText(t.states.active);
});

test("the student sees who substitutes the mentor; axe in both themes", async ({ page }, info) => {
  await serve(page, "student", { rows: [row("student", "scheduled")] }, { propose: { status: 500, json: {} } });
  await page.goto("/aplikacija/student/zahtjev-za-mentorstvo");
  const shown = page.getByTestId("substitution-student");
  await expect(shown).toContainText("Petar Primjerni mijenja mentora Marija Mentorić");
  await expect(shown).toContainText(t.student.period("1. 2. 2027. – 28. 2. 2027."));
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    await axe(page, info, `student-zamjena-${theme}`);
  }
});
