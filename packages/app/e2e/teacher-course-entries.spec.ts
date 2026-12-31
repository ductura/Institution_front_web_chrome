// WEB-NUZ-NZ (NZ-1, NZ-2, NZ-10): the teacher reaches every screen of an assignment from the course card,
// chooses the assignment for an extension or the Merlin export (one whose deadline has passed too), and
// reads the overview and the roster with the facts the contract gives. axe at 390 and 1280 px in the dark
// and the light theme; the chooser by keyboard. The institution server is faked per test; invented data only.
import AxeBuilder from "@axe-core/playwright";

import { settle, setTheme, BLOCKING, WCAG_TAGS } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const K1 = "6b1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e11";
const A1 = "6b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const A2 = "6b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c12";
const S1 = "6b2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c21";
const S2 = "6b2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c22";
const S3 = "6b2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c23";
const TEACHER = "6b3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31";
const task = (id: string, title: string, dueAt: string) => ({
  id, title, workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z", dueAt, currentVersion: 1, enrolledStudents: 3,
});
const SECOND_TASK = task(A2, "Ogledni esej", "2026-11-08T22:59:00.000Z");
const COURSE = {
  id: K1, name: "Ogledni kolegij ulaza", academicYear: "2026/2027", aiPolicy: "partially_allowed",
  assignments: [task(A1, "Ogledni seminar", "2099-12-15T22:59:00.000Z"), SECOND_TASK],
};
const person = (studentId: string, givenName: string) => ({ studentId, givenName, familyName: "Oglednić", groupName: "Grupa 2" });
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

async function teacher(page: Page, { students = true } = {}) {
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me({
    roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" },
  }))));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [COURSE] })));
  await page.route(`**/api/v1/courses/${K1}/team/view`, (route) => route.fulfill(json({
    role: "holder", holderId: TEACHER, assistants: [], students: [], groups: [],
  })));
  await page.route(`**/api/v1/courses/${K1}/team/candidates`, (route) => route.fulfill(json({ candidates: [] })));
  await page.route(`**/api/v1/courses/${K1}/team`, (route) => route.request().method() === "GET"
    ? route.fulfill(json({ holderId: TEACHER, assistantIds: [] })) : route.fallback());
  await page.route(`**/api/v1/institution/assignments/*`, (route) => route.fulfill(json({ code: "not_found" }, 404)));
  await page.route(`**/api/v1/teacher/courses/${K1}/students`, (route) => route.fulfill(json({ students: students ? [
    { ...person(S1, "Ana"), assignments: [{ assignmentId: A1, documentId: "izmisljeni-rad-1", workState: "submitted" }, { assignmentId: A2, documentId: null, workState: "not_started" }] },
    { ...person(S2, "Iva"), assignments: [{ assignmentId: A1, documentId: "izmisljeni-rad-2", workState: "in_progress" }, { assignmentId: A2, documentId: null, workState: "not_started" }] },
    { ...person(S3, "Luka"), assignments: [{ assignmentId: A1, documentId: null, workState: "not_started" }, { assignmentId: A2, documentId: null, workState: "not_started" }] },
  ] : [] })));
  const overview = [
    { ...person(S1, "Ana"), submitted: true, requestedMinute: "2026-11-05T20:14:00.000Z", afterDeadline: false, evidenceRecord: "continuous" },
    { ...person(S2, "Iva"), submitted: false, requestedMinute: null, afterDeadline: null, evidenceRecord: null },
    { ...person(S3, "Luka"), submitted: false, requestedMinute: null, afterDeadline: null, evidenceRecord: null },
  ];
  for (const id of [A1, A2]) {
    await page.route(`**/api/v1/teacher/assignments/${id}/overview`, (route) => route.fulfill(json({ students: id === A1 ? overview : overview.map((r) => ({ ...r, submitted: false, requestedMinute: null, afterDeadline: null, evidenceRecord: null })) })));
    await page.route(`**/api/v1/teacher/assignments/${id}/submissions`, (route) => route.fulfill(json({ submissions: id === A1
      ? [{ studentId: S1, documentId: "izmisljeni-rad-1", submitted: true, revision: 3, requestedMinute: "2026-11-05T20:14:00.000Z", afterDeadline: false }] : [] })));
    await page.route(`**/api/v1/teacher/assignments/${id}/deadline-extensions`, (route) => route.request().method() === "GET"
      ? route.fulfill(json({ extensions: id === A1 ? [{
        id: "6b4b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c41", scope: "one", studentId: S2, previousDueAt: "2099-12-15T22:59:00.000Z",
        dueAt: "2099-12-20T22:59:00.000Z", reasonId: "justified", createdBy: TEACHER, createdAt: "2026-11-20T08:00:00.000Z",
      }] : [] }))
      : route.fallback());
  }
}

/** The course page: the tasks and the entries; the rest of the course sits behind "Više za kolegij". */
async function openCourse(page: Page) {
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}`);
}
async function openMore(page: Page) {
  await page.getByText("Više za kolegij", { exact: true }).click();
}

async function axe(page: Page) {
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

for (const width of [320, 390]) {
  test(`Course picker keeps the course until explicit confirmation at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await teacher(page);
    const second = { ...COURSE, id: "6b1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e12",
      name: "Metode istraživanja i primijenjena statistika u društvenim znanostima", assignments: [] };
    await page.route("**/api/v1/teacher/courses", route => route.fulfill(json({ courses: [COURSE, second] })));
    await page.route(`**/api/v1/courses/${second.id}/team/view`, route => route.fulfill(json({
      role: "holder", holderId: TEACHER, assistants: [], students: [], groups: [],
    })));
    await openCourse(page);
    const select = page.getByRole("combobox", { name: "Odaberi kolegij" });
    const open = page.getByRole("button", { name: "Otvori kolegij", exact: true });
    await expect(select).toHaveValue(K1);
    await expect(open).toBeDisabled();
    await select.focus();
    await select.selectOption(second.id);
    await expect(select).toBeFocused();
    await expect(open).toBeEnabled();
    await expect(page).toHaveURL(`/aplikacija/nastavnik/moji-kolegiji/${K1}`);
    await expect(page.getByRole("heading", { name: COURSE.name, level: 1 })).toBeVisible();
    await expect(open).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.keyboard.press("Tab");
    await expect(open).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/aplikacija/nastavnik/moji-kolegiji/${second.id}`);
    await expect(page.getByRole("heading", { name: second.name, level: 1 })).toBeVisible();
    await expect(select).toHaveValue(second.id);
    await expect(open).toBeDisabled();
  });
}

test("NZ-1: every assignment of the card leads to its own screens", async ({ page }) => {
  await teacher(page);
  await page.goto("/aplikacija/nastavnik/moji-kolegiji");
  const direct = page.getByRole("main").getByRole("link", { name: /^Ogledni kolegij ulaza/ });
  await expect(direct).toHaveAttribute("href", `/aplikacija/nastavnik/moji-kolegiji/${K1}`);
  await direct.click();
  await expect(page).toHaveURL(`/aplikacija/nastavnik/moji-kolegiji/${K1}`);
  // Daniel 8. 12.: "Brz put kroz radove" is the card's one link; the other entries are behind its chevron.
  await expect(page.getByRole("link", { name: "Brz put kroz radove: Ogledni esej" })).toHaveAttribute("href", `/aplikacija/nastavnik/brz-put?zadatak=${A2}`);
  await page.getByRole("button", { name: "Pojedinosti zadatka: Ogledni esej" }).click();
  const entries = page.getByRole("group", { name: "Radnje zadatka: Ogledni esej" });
  await expect(entries.getByRole("link")).toHaveText(["Predaje", "Uredi (nova verzija)", "Dupliciraj zadatak", "Međurokovi", "Produljenje", "Izvoz"]);
  await expect(entries.getByRole("link", { name: /Dupliciraj zadatak/ })).toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${A2}/uredi?kopiraj=1`);
  await expect(entries.getByRole("link", { name: /Međurokovi/ })).toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${A2}/uredi?medurokovi=1`);
  await expect(page.getByRole("link", { name: "Sve predaje, Zbirni pregled", exact: true })).toHaveAttribute("href", `/aplikacija/nastavnik/zbirni-pregled?kolegij=${K1}`);
});

test("NZ-1: the second assignment card opens its own milestones screen", async ({ page }) => {
  await teacher(page);
  const { title, opensAt, dueAt, workType, currentVersion } = SECOND_TASK;
  const milestoneTitle = "Ogledni nacrt eseja";
  await page.route(`**/api/v1/institution/assignments/${A2}`, (route) => route.fulfill(json({
    assignmentId: A2, courseId: K1, versionNo: currentVersion, title, instructions: "", workType,
    opensAt, dueAt, aiPolicy: COURSE.aiPolicy, aiPurposes: ["literature_search"],
    evidenceProfile: "basic", importAllowed: false, wordMin: null, wordMax: null,
  })));
  await page.route(`**/api/v1/teacher/assignments/${A2}/milestones`, (route) => route.request().method() === "GET"
    ? route.fulfill(json({ milestones: [{
      id: "7b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c25", title: milestoneTitle, description: "", dueAt: "2026-10-25T22:59:00.000Z",
    }] }))
    : route.fallback());

  await openCourse(page);
  await page.getByRole("button", { name: `Pojedinosti zadatka: ${title}`, exact: true }).click();
  const entries = page.getByRole("group", { name: `Radnje zadatka: ${title}`, exact: true });
  await entries.getByRole("link", { name: `Međurokovi: ${title}`, exact: true }).click();

  await expect(page).toHaveURL(`/aplikacija/nastavnik/zadatak/${A2}/uredi?medurokovi=1`);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Međurokovi", level: 1, exact: true })).toBeVisible();
  await expect(main.getByText(title, { exact: true })).toBeVisible();
  const milestones = main.getByRole("list", { name: "Međurokovi zadatka", exact: true });
  await expect(milestones.getByText(milestoneTitle, { exact: true })).toBeVisible();
});

test("NZ-2: the extension chooser offers a passed deadline and N-13 says it has passed", async ({ page }) => {
  await teacher(page);
  await openCourse(page);
  await openMore(page);
  // By keyboard: focus the button, open with Enter, choose, go.
  await page.getByRole("button", { name: "Produljenje roka…" }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Produljenje roka" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Nastavi" }).click();
  await expect(dialog.getByText("Odaberite zadatak da biste nastavili.")).toBeVisible();
  await dialog.getByLabel("Zadatak").selectOption({ label: "Ogledni esej, rok je prošao" });
  await dialog.getByRole("link", { name: "Nastavi" }).click();
  await expect(page).toHaveURL(`/aplikacija/nastavnik/zadatak/${A2}/produljenje`);
  await expect(page.getByText("Rok ovog zadatka je prošao.")).toBeVisible();
  await expect(page.getByText(/posebnu iznimku za predaju nakon roka.*oznaku „iznimka”/)).toBeVisible();
});

test("NZ-2: the Merlin chooser goes to the export of the chosen assignment", async ({ page }) => {
  await teacher(page);
  await openCourse(page);
  await openMore(page);
  await page.getByRole("button", { name: "Izvoz za Merlin…" }).click();
  const dialog = page.getByRole("dialog", { name: "Izvoz za Merlin" });
  await dialog.getByLabel("Zadatak").selectOption({ label: "Ogledni seminar, rok 15. 12. 2099. u 23:59" });
  await expect(dialog.getByRole("link", { name: "Nastavi" })).toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${A1}/merlin`);
});

test("NZ-1: the redirect of /nastavnik/kolegiji keeps the interrupted-publish banner", async ({ page }) => {
  await teacher(page);
  await page.goto("/aplikacija/nastavnik/kolegiji-i-kodovi?objava=prekinuta&zadatak=Ogledni%20esej");
  await expect(page).toHaveURL(/\/aplikacija\/nastavnik\/moji-kolegiji\?objava=prekinuta&zadatak=/);
  await expect(page.getByText("Objava zadatka „Ogledni esej” prekinuta je i ishod nije poznat.")).toBeVisible();
});

test("NZ-10: the overview of one course joins version, state, deadline and the link to the work", async ({ page }) => {
  await teacher(page);
  await page.goto(`/aplikacija/nastavnik/zbirni-pregled?kolegij=${K1}`);
  await page.getByRole("button", { name: "Proširi sve" }).click();
  await expect(page.getByText("Kolegij: Ogledni kolegij ulaza.")).toBeVisible();
  const card = page.getByRole("region", { name: /Ogledni seminar/ }).first();
  const table = page.getByRole("table", { name: "Studenti i predaje" }).first();
  await expect(table).toBeVisible();
  await table.getByRole("button", { name: /Ana Oglednić/ }).click();
  await expect(table.getByRole("link", { name: "Otvori rad: Ana Oglednić" })).toHaveAttribute("href", "/aplikacija/nastavnik/rad/izmisljeni-rad-1");
  await page.getByRole("button", { name: "Popis", exact: true }).click();
  const list = page.getByRole("list", { name: "Studenti i predaje" }).first();
  const student = (name: RegExp) => list.getByRole("listitem").filter({ hasText: name });
  await expect(student(/Ana Oglednić/)).toContainText("Predaja: 5. 11. 2026. u 21:14, verzija 3");
  await expect(list.getByRole("link", { name: "Otvori rad: Ana Oglednić" })).toHaveAttribute("href", "/aplikacija/nastavnik/rad/izmisljeni-rad-1");
  await expect(student(/Iva Oglednić/)).toContainText("u pisanju, rok produljen");
  await expect(student(/Iva Oglednić/)).toContainText("Rok produljen do 20. 12. 2099. u 23:59");
  await expect(student(/Luka Oglednić/)).toContainText("nije započeo");
  await expect(card).toBeVisible();
  await expect(page.getByRole("group", { name: "Radnje zadatka: Ogledni esej" }).getByRole("link", { name: "Produljenje" }))
    .toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${A2}/produljenje`);
});

test("F4-PM2-R08: the overview shows the accommodation mark the server holds, only on the marked student; axe", async ({ page }) => {
  await teacher(page);
  const asked: string[] = [];
  // D-50: the server answers the mark only (teacher.student-accommodation.get); Ana is marked, the others are not.
  await page.route("**/api/v1/teacher/assignments/*/students/*/accommodation", (route) => {
    asked.push(route.request().url());
    return route.fulfill(json({ marked: route.request().url().includes(S1) }));
  });
  await page.goto(`/aplikacija/nastavnik/zbirni-pregled?kolegij=${K1}`);
  await page.getByRole("button", { name: "Proširi sve" }).click();
  const table = page.getByRole("table", { name: "Studenti i predaje" }).first();
  await expect(table).toBeVisible();
  await page.getByRole("button", { name: "Popis", exact: true }).click();
  const list = page.getByRole("list", { name: "Studenti i predaje" }).first();
  const student = (name: RegExp) => list.getByRole("listitem").filter({ hasText: name });
  await expect(student(/Ana Oglednić/)).toBeVisible();
  await expect(page.getByText("Oznake odobrene prilagodbe trenutačno nisu dostupne. Pokušajte ponovno.")).toHaveCount(0);
  await expect(student(/Ana Oglednić/).getByText("(odobrena prilagodba)")).toBeVisible();
  await expect(student(/Iva Oglednić/).getByText("(odobrena prilagodba)")).toHaveCount(0);
  expect(asked.length).toBeGreaterThan(0);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await axe(page)).toEqual([]);
  }
});

test("NZ-10: the roster says time, version and the extended deadline", async ({ page }) => {
  await teacher(page);
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}/popis-studenata`);
  for (const [name, detail] of [
    ["Ana Oglednić", "Predano 5. 11. 2026. u 21:14, prije roka, verzija 3, zapis je cjelovit"],
    ["Iva Oglednić", "Rok produljen do 20. 12. 2099. u 23:59."],
  ] as const) {
    const row = page.getByTestId("n04-student").filter({ hasText: name });
    const toggle = row.getByRole("button", { name: `Upis studenta: ${name}` });
    const work = row.getByTestId("n04-work").filter({ hasText: detail });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(work).toBeVisible();
    await expect(work).toContainText(detail);
  }
});

test("NZ-1: an empty roster's „Izdaj novi kod” opens dk-h on the course card", async ({ page }) => {
  await teacher(page, { students: false });
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}/popis-studenata`);
  await page.getByRole("link", { name: "Izdaj novi kod" }).click();
  await expect(page).toHaveURL(`/aplikacija/nastavnik/moji-kolegiji/${K1}?kod=${K1}`);
  await expect(page.getByRole("dialog", { name: "Izdati novi kod za upis?" })).toBeVisible();
});

test("NZ-1: Brz put without an assignment shows the first one with the chooser", async ({ page }) => {
  await teacher(page);
  await page.route("**/api/v1/teacher/fast-path", (route) => route.fulfill(json({ kind: "ok", students: [] })));
  await page.goto("/aplikacija/nastavnik/brz-put");
  await expect(page.getByLabel("Zadatak")).toHaveValue(A1);
  await page.getByLabel("Zadatak").selectOption(A2);
  await expect(page).toHaveURL("/aplikacija/nastavnik/brz-put");
  await page.getByRole("button", { name: "Otvori" }).click();
  await expect(page).toHaveURL(`/aplikacija/nastavnik/brz-put?zadatak=${A2}`);
});

test("NZ-1: the Brz put chooser opens an assignment only through Otvori, by keyboard, and keeps the focus", async ({ page }) => {
  await teacher(page);
  await page.route("**/api/v1/teacher/fast-path", (route) => route.fulfill(json({ kind: "ok", students: [] })));
  await page.goto(`/aplikacija/nastavnik/brz-put?zadatak=${A1}`);
  const chooser = page.getByLabel("Zadatak");
  await expect(chooser).toHaveValue(A1);
  await chooser.focus();
  // An arrow key on the closed select only chooses (WCAG 3.2.2): no navigation, the focus stays.
  await page.keyboard.press("ArrowDown");
  await expect(page).toHaveURL(`/aplikacija/nastavnik/brz-put?zadatak=${A1}`);
  await expect(chooser).toBeFocused();
  await chooser.selectOption(A2);
  await expect(page).toHaveURL(`/aplikacija/nastavnik/brz-put?zadatak=${A1}`);
  await page.keyboard.press("Tab");
  const open = page.getByRole("button", { name: "Otvori" });
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/aplikacija/nastavnik/brz-put?zadatak=${A2}`);
  await expect(page.getByLabel("Zadatak")).toHaveValue(A2);
  await expect(open).toBeFocused();
});

test("NZ-1 and NZ-2: the empty overview leads to the assignment form", async ({ page }) => {
  await teacher(page);
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [] })));
  await page.goto("/aplikacija/nastavnik/zbirni-pregled");
  await expect(page.getByRole("link", { name: "Dodaj zadatak" })).toHaveAttribute("href", "/aplikacija/nastavnik/zadatak/novi");
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`axe: card with the chooser open and the overview, ${width} px, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await teacher(page);
      await openCourse(page);
      // The app sets the stored theme when it mounts, so the switch waits until the card is on the screen.
      await expect(page.getByRole("button", { name: "Pojedinosti zadatka: Ogledni esej" })).toBeVisible();
      await setTheme(page, theme);
      await page.getByRole("button", { name: "Pojedinosti zadatka: Ogledni esej" }).click();
      await expect(page.getByRole("group", { name: "Radnje zadatka: Ogledni esej" })).toBeVisible();
      expect(await axe(page)).toEqual([]);
      await openMore(page);
      await page.getByRole("button", { name: "Produljenje roka…" }).click();
      await expect(page.getByRole("dialog", { name: "Produljenje roka" })).toBeVisible();
      expect(await axe(page)).toEqual([]);
      await page.goto(`/aplikacija/nastavnik/zbirni-pregled?kolegij=${K1}`);
      await page.getByRole("button", { name: "Proširi sve" }).click();
      await setTheme(page, theme);
      if (width === 390) {
        const name = page.getByRole("table", { name: "Studenti i predaje" }).first().getByRole("button", { name: /Ana Oglednić/ });
        await expect(name).toHaveAttribute("aria-expanded", "false");
        await name.click();
        await expect(name).toHaveAttribute("aria-expanded", "true");
      }
      await expect(page.getByText("verzija 3")).toBeVisible();
      expect(await axe(page)).toEqual([]);
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(scroll).toBeLessThanOrEqual(0);
    });
  }
}

test("Course progress on the dashboard and submissions honours suppression", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await teacher(page);
  await page.route("**/api/v1/institution/assignments/*", route => {
    const a = COURSE.assignments.find(item => route.request().url().endsWith(item.id))!;
    return route.fulfill(json({
      assignmentId: a.id, courseId: K1, title: a.title, versionNo: 1, instructions: "Upute za zadatak.",
      workType: "seminar_paper", opensAt: a.opensAt, dueAt: a.dueAt, aiPolicy: "partially_allowed",
      aiPurposes: ["proofreading"], evidenceProfile: "basic", importAllowed: false,
      wordMin: 1500, wordMax: 2500, isPractice: false,
    }));
  });
  let small = false;
  await page.route(`**/api/v1/courses/${K1}/aggregate`, route => route.fulfill(json({
    status: "available", started: 14, submitted: 8, stages: { submitted: 8, inProgress: 6, notStarted: small ? 3 : 6 },
  })));
  await page.goto("/aplikacija/nastavnik/moji-kolegiji");
  const row = page.getByRole("main").getByRole("link", { name: /^Ogledni kolegij ulaza/ });
  await row.scrollIntoViewIfNeeded();
  await expect(row).toContainText("8 od 20 predano");
  await row.click();
  const heading = page.getByRole("heading", { name: "Predaje", exact: true });
  await expect(heading).toBeVisible();
  const bar = page.locator("main i[role=img]");
  await expect(bar).toHaveAccessibleName(/Predano.*40/);
  await expect(page.getByRole("link", { name: "Stanje kolegija" })).toHaveAttribute("href", `/aplikacija/nastavnik/moji-kolegiji/${K1}/zbirni-pregled`);
  small = true;
  const read = page.waitForResponse(r => r.url().endsWith("/aggregate"));
  await page.reload();
  await read;
  await expect(heading).toBeVisible();
  await expect(bar).toHaveCount(0);
});

// WEB-ANALITIKA-ZBIRNO-E2E: the aggregate page as the teacher reaches it, by the real link and back. What each
// answer shows in detail is in CourseAggregatePage.dom.test.ts; here the built page must fit a phone in every state.
for (const width of [320, 400]) {
  test(`Stanje kolegija opens the aggregate and leads back, in every state, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await teacher(page);
    const stages = (notStarted: number, inProgress: number, submitted: number) => json({
      status: "available", started: inProgress + submitted, submitted, stages: { notStarted, inProgress, submitted },
    });
    let answer = stages(5, 5, 10);
    await page.route(`**/api/v1/courses/${K1}/aggregate`, (route) => route.fulfill(answer));
    const fits = () => expect.poll(() => page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const aggregateUrl = `/aplikacija/nastavnik/moji-kolegiji/${K1}/zbirni-pregled`;

    await openCourse(page);
    await page.getByRole("link", { name: "Stanje kolegija" }).click();
    await expect(page).toHaveURL(aggregateUrl);
    await expect(page.getByRole("heading", { name: `${COURSE.name}: zbirni pregled`, level: 1 })).toBeVisible();
    const view = page.getByRole("region", { name: "Zbirni pregled kolegija", exact: true });
    const measures = view.getByRole("list", { name: "Udjeli po stanju rada" }).getByRole("listitem");
    // Exactly five students in a group is enough to show it.
    await expect(measures).toHaveCount(3);
    await expect(measures.nth(0)).toContainText("10 od 20");
    await expect(measures.nth(1)).toContainText("5 od 20");
    await expect(measures.nth(2)).toContainText("5 od 20");
    await fits();

    await page.goBack();
    await expect(page).toHaveURL(`/aplikacija/nastavnik/moji-kolegiji/${K1}`);
    await expect(page.getByRole("heading", { name: COURSE.name, level: 1 })).toBeVisible();

    // One group of four: no number and no share of any group, so the four cannot be worked out.
    answer = stages(4, 6, 10);
    await page.getByRole("link", { name: "Stanje kolegija" }).click();
    await expect(measures).toHaveCount(3);
    await expect(view.getByText("Nije prikazano", { exact: true })).toHaveCount(3);
    await expect(view).not.toContainText(/\d/);
    await expect(view.getByRole("progressbar")).toHaveCount(0);
    await fits();

    // The whole course below the threshold: said in words, never as zero or a percentage.
    answer = json({ status: "suppressed" });
    await page.reload();
    await expect(view.getByRole("heading", { name: "Premalo studenata za prikaz" })).toBeVisible();
    await expect(view).not.toContainText(/\d|%/);
    await expect(view.getByRole("progressbar")).toHaveCount(0);
    await fits();

    // A failed read is a failure with a retry, not an empty course.
    answer = json({ code: "unavailable" }, 503);
    await page.reload();
    await expect(view.getByRole("alert")).toHaveText("Zbirni pregled trenutačno nije dostupan.");
    await expect(view).not.toContainText("još nema podataka");
    await expect(view).not.toContainText(/\d|%/);
    await fits();
    answer = stages(5, 5, 10);
    await view.getByRole("button", { name: "Pokušaj ponovno" }).click();
    await expect(measures).toHaveCount(3);

    await page.getByRole("main").getByRole("link", { name: "Popis studenata" }).click();
    await expect(page).toHaveURL(`/aplikacija/nastavnik/moji-kolegiji/${K1}/popis-studenata`);
    await expect(page.getByTestId("n04-student").first()).toBeVisible();
  });
}
