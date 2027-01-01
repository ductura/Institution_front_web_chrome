import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";

import type { TeacherCourse } from "../../../src/components/teacher/teacher-courses-read";
import { assignmentSetupHr as wizard, messagesHr } from "../../../src/lib/i18n/messages.hr";
import { publishHr } from "../src/host/teacher/publish/messages.hr";

const fixtures = JSON.parse(readFileSync(new URL("./fixtures/teacher.json", import.meta.url), "utf8")) as {
  "teacher.courses.get": { courses: TeacherCourse[] };
};

const newPath = "/aplikacija/nastavnik/zadatak/novi";
const { assignment, existingCourse } = messagesHr.teacher;
const { newVersion, workLanguageException } = messagesHr.teacher;
const course = fixtures["teacher.courses.get"].courses[0]!;
const current = {
  assignmentId: "a04d5e6f-7081-4c93-9da4-e5f607182904", courseId: course.id, versionNo: 2,
  title: "Ogledni seminar", instructions: "Upute za ogledni zadatak.", workType: "seminar_paper",
  opensAt: "2026-10-01T06:00:00.000Z", dueAt: "2027-01-31T22:59:00.000Z", aiPolicy: "partially_allowed",
  aiPurposes: ["proofreading"], evidenceProfile: "basic", importAllowed: false, wordMin: 1500, wordMax: 2500,
};
const documentId = "izmisljeni-rad-01";
const teacherPath = `/aplikacija/nastavnik/zadatak/${current.assignmentId}`;
const assignmentApi = `**/api/v1/institution/assignments/${current.assignmentId}`;
const workApi = `${assignmentApi}/works/${documentId}/work-language`;

async function teacherSession(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: {
      roles: ["teacher"], displayName: null,
      institution: { slug: "izmisljeni-fakultet", displayName: "Ogledni fakultet" },
      journalScope: "a".repeat(64), sessionTag: "b".repeat(64),
    },
  }));
  await page.route("**/api/v1/auth/login?*", (route) => route.fulfill({ body: "Lažni AAI@EduHr" }));
}

test("teacher selects a course and sees publication only after the API confirms it", async ({ page }) => {
  await teacherSession(page);
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill({ json: fixtures["teacher.courses.get"] }));

  await page.route(`**/api/v1/teacher/assignments/12345678-0000-4000-8000-000000000001/declaration-required`, (route) => route.fulfill({ json: { required: true, changedAt: null } }));
  let confirm!: () => void;
  const confirmed = new Promise<void>((resolve) => { confirm = resolve; });
  await page.route(`**/api/v1/institution/courses/${course.id}/assignments`, async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toMatchObject({ title: "Ogledni novi zadatak", aiPolicy: course.aiPolicy });
    await confirmed;
    await route.fulfill({ status: 201, json: { id: "12345678-0000-4000-8000-000000000001" } });
  });

  await page.goto(newPath);
  const choice = page.getByRole("combobox", { name: wizard.choose });
  await choice.selectOption(course.id);
  await expect(choice).toHaveValue(course.id);
  await expect(page).toHaveURL(newPath);
  await page.getByRole("button", { name: wizard.next, exact: true }).click();
  await expect(page).toHaveURL(`${newPath}?kolegij=${course.id}`);
  await page.getByLabel("Naslov zadatka", { exact: true }).fill("Ogledni novi zadatak");
  await page.getByLabel("Otvaranje", { exact: true }).fill("10. 1. 2027. 10:00");
  await page.getByLabel("Rok", { exact: true }).fill("30. 1. 2027. 16:00");
  await page.getByRole("button", { name: "Pregled i objava" }).click();
  // EF-194: the look-over list, and from it back to the part of the form it names.
  const check = page.getByRole("region", { name: "Provjera prije objave" });
  await expect(check.getByRole("listitem")).toHaveCount(4);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  await check.getByRole("button", { name: "Uredi: Kriteriji ocjenjivanja" }).click();
  await expect(page.locator("#zs-criteria")).toBeFocused();
  await expect(page.locator("#zs-criteria")).toBeInViewport();
  await page.getByRole("button", { name: "Pregled i objava" }).click();
  try {
    await page.getByRole("button", { name: assignment.publish, exact: true }).click();
    // NAS-19: the prototype's loading text, and no confirmation before the server answered.
    await expect(page.getByRole("status").filter({ hasText: publishHr.pending })).toBeVisible();
    await expect(page.getByText(wizard.publishedNotice)).toHaveCount(0);
  } finally {
    confirm();
  }
  // Back on /nastavnik, the toast says it (F4-NAS-R13).
  await expect(page).toHaveURL("/aplikacija/nastavnik/moji-kolegiji");
  await expect(page.getByRole("status").filter({ hasText: wizard.publishedNotice })).toBeVisible();
});

test("course read 401 returns to the selected course after AAI@EduHr sign-in", async ({ page }) => {
  await teacherSession(page);
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill({ status: 401, json: { code: "unauthorized" } }));
  const path = `${newPath}?kolegij=${course.id}`;
  await page.goto(path);
  await expect(page).toHaveURL(/\/api\/v1\/auth\/login\?/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(path);
});

test("course read failure is visible and retry loads the course list", async ({ page }) => {
  await teacherSession(page);
  let failed = false;
  await page.route("**/api/v1/teacher/courses", (route) => {
    if (failed) return route.fulfill({ json: fixtures["teacher.courses.get"] });
    failed = true;
    return route.fulfill({ status: 503, json: { code: "unavailable" } });
  });
  await page.goto(newPath);
  await expect(page.getByRole("alert").filter({ hasText: existingCourse.unavailable.replace(/ Pokušajte ponovno\.$/, "") })).toBeVisible();
  await page.getByRole("button", { name: messagesHr.teacherCourses.retry }).click();
  const picker = page.getByRole("combobox", { name: wizard.choose });
  await expect(picker).toBeVisible();
  await expect(picker.locator("option").filter({ hasText: course.name })).toHaveCount(1);
});

test("teacher publishes the next version and the return link stays in the Chrome host", async ({ page }) => {
  await teacherSession(page);
  await page.route(assignmentApi, (route) => route.fulfill({ json: current }));
  let confirm!: () => void;
  const confirmed = new Promise<void>((resolve) => { confirm = resolve; });
  await page.route(`${assignmentApi}/versions`, async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toMatchObject({ expectedVersion: 2, title: "Ogledni seminar s novim naslovom" });
    await confirmed;
    await route.fulfill({ status: 201, json: { assignmentId: current.assignmentId, versionNo: 3 } });
  });
  await page.goto(`${teacherPath}/uredi`);
  await page.getByLabel(assignment.title, { exact: true }).fill("Ogledni seminar s novim naslovom");
  const published = page.getByText(newVersion.published.replace("{n}", "3"), { exact: true });
  try {
    await page.getByRole("button", { name: newVersion.publish.replace("{n}", "3") }).click();
    await expect(page.getByRole("button", { name: newVersion.pending })).toBeDisabled();
    await expect(published).toHaveCount(0);
  } finally {
    confirm();
  }
  await expect(published).toBeVisible();
  const links = page.locator("form").getByRole("link", { name: messagesHr.teacher.backCourses });
  await expect(links).toHaveAttribute("href", "/aplikacija/nastavnik/moji-kolegiji");
});

test("version conflict reloads the current version before another write", async ({ page }) => {
  await teacherSession(page);
  let versionNo = current.versionNo;
  await page.route(assignmentApi, (route) => route.fulfill({ json: { ...current, versionNo } }));
  await page.route(`${assignmentApi}/versions`, (route) => {
    versionNo += 1;
    return route.fulfill({ status: 409, json: { code: "version_conflict" } });
  });
  await page.goto(`${teacherPath}/uredi`);
  await page.getByLabel(assignment.title, { exact: true }).fill("Zastarjela izmjena oglednog seminara");
  await page.getByRole("button", { name: newVersion.publish.replace("{n}", "3") }).click();
  await expect(page.getByRole("alert").filter({ hasText: newVersion.errors.conflict })).toBeVisible();
  await page.getByText(newVersion.reload, { exact: true }).click();
  await expect(page.getByText(newVersion.current.replace("{n}", "3"), { exact: true })).toBeVisible();
});

test("teacher changes the work language only after a confirmed API response", async ({ page }) => {
  await teacherSession(page);
  let confirm!: () => void;
  const confirmed = new Promise<void>((resolve) => { confirm = resolve; });
  await page.route(workApi, async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { title: current.title, assignmentLanguage: "hr", exception: null } });
      return;
    }
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ language: "en" });
    await confirmed;
    await route.fulfill({ json: { language: "en" } });
  });
  await page.goto(`${teacherPath}/rad/${documentId}/jezik`);
  const en = messagesHr.workspace.upute.workLanguages.en;
  await page.getByRole("radio", { name: en, exact: true }).check();
  const saved = page.getByRole("status").filter({ hasText: workLanguageException.saved.replace("{language}", en) });
  try {
    await page.getByRole("button", { name: workLanguageException.save }).click();
    await expect(page.getByRole("button", { name: workLanguageException.pending })).toBeDisabled();
    await expect(saved).toHaveCount(0);
  } finally {
    confirm();
  }
  await expect(saved).toBeVisible();
});

for (const { name, path, api, unavailable } of [
  { name: "assignment version", path: `${teacherPath}/uredi`, api: assignmentApi, unavailable: newVersion.unavailable },
  { name: "work language", path: `${teacherPath}/rad/${documentId}/jezik`, api: workApi, unavailable: workLanguageException.unavailable },
]) {
  test(`${name} read 401 returns to the same host after sign-in`, async ({ page }) => {
    await teacherSession(page);
    await page.route(api, (route) => route.fulfill({ status: 401, json: { code: "unauthorized" } }));
    await page.goto(path);
    await expect(page).toHaveURL(/\/api\/v1\/auth\/login\?/);
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(path);
  });

  test(`${name} read failure is visible`, async ({ page }) => {
    await teacherSession(page);
    await page.route(api, (route) => route.fulfill({ status: 503, json: { code: "unavailable" } }));
    await page.goto(path);
    await expect(page.getByRole("alert").filter({ hasText: unavailable.replace(/ Pokušajte ponovno\.$/, "") })).toBeVisible();
    await expect(page.getByRole("button", { name: messagesHr.teacherCourses.retry })).toBeVisible();
  });
}

test("form (WEB-2146): errors are listed in one box, nothing is published before the review, and going back keeps the input", async ({ page }) => {
  await teacherSession(page);
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill({ json: fixtures["teacher.courses.get"] }));
  await page.goto(`${newPath}?kolegij=${course.id}`);

  const review = page.getByRole("button", { name: "Pregled i objava" });
  await review.click();
  await expect(page.locator("#wz-err")).toContainText("Obrazac ima pogreške: naslov je obavezan");
  await expect(page.getByLabel("Naslov zadatka", { exact: true })).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Naslov zadatka", { exact: true }).fill("Ogledni zadatak za povratak");
  await page.getByLabel("Otvaranje", { exact: true }).fill("10. 1. 2027. 10:00");
  await page.getByLabel("Rok", { exact: true }).fill("5. 1. 2027. 10:00");
  await review.click();
  await expect(page.locator("#wz-err")).toContainText("rok mora biti nakon otvaranja");

  await page.getByLabel("Rok", { exact: true }).fill("30. 1. 2027. 16:00");
  await review.click();
  await expect(page.getByRole("button", { name: "Objavi zadatak" })).toBeVisible();
  await page.getByRole("button", { name: "Natrag na obrazac" }).click();
  await expect(page.getByLabel("Naslov zadatka", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Naslov zadatka", { exact: true })).toHaveValue("Ogledni zadatak za povratak");
  await expect(page.getByLabel("Otvaranje", { exact: true })).toHaveValue("10. 1. 2027. 10:00");
});

for (const width of [320, 390, 1280]) {
  test(`VIZ-POLIR-5: work language pills retain native radio keyboard and explicit save (${width} px)`, async ({ page }) => {
    test.setTimeout(60_000);
    await teacherSession(page);
    let posts = 0;
    await page.route(workApi, async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({ json: { title: current.title, assignmentLanguage: "hr", exception: null } });
        return;
      }
      expect(route.request().method()).toBe("POST");
      posts += 1;
      expect(route.request().postDataJSON()).toEqual({ language: "en" });
      await route.fulfill({ json: { language: "en" } });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${teacherPath}/rad/${documentId}/jezik`);
    const group = page.getByRole("group", { name: workLanguageException.link, exact: true });
    const names = messagesHr.workspace.upute.workLanguages;
    const asAssignment = group.getByRole("radio", { name: workLanguageException.asAssignment.replace("{language}", names.hr), exact: true });
    const hr = group.getByRole("radio", { name: names.hr, exact: true });
    const en = group.getByRole("radio", { name: names.en, exact: true });
    await expect(asAssignment).toBeChecked();
    await expect(group.getByRole("radio")).toHaveCount(3);
    await expect(page.getByRole("button", { name: workLanguageException.save })).toBeDisabled();
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await asAssignment.focus();
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowRight");
      await expect(hr).toBeChecked();
      await page.keyboard.press("ArrowRight");
      await expect(en).toBeChecked();
      await expect(en).toBeFocused();
      expect(await en.evaluate((el) => {
        const style = getComputedStyle(el);
        return style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2;
      })).toBe(true);
      for (const radio of [asAssignment, hr, en]) {
        const bounds = (await radio.boundingBox())!;
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
      }
      await expect.poll(() => group.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      expect((await group.boundingBox())!.width).toBeLessThanOrEqual(width);
      const { violations } = await new AxeBuilder({ page }).include('form[aria-labelledby="jezik-rada-studenta"]')
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
      expect(posts).toBe(0);
    }
    await page.getByRole("button", { name: workLanguageException.save }).click();
    await expect(page.getByRole("status").filter({ hasText: workLanguageException.saved.replace("{language}", names.en) })).toBeVisible();
    expect(posts).toBe(1);
  });
}

test("assignment settings remain usable with reduced motion and a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await teacherSession(page);
  await page.route("**/api/v1/teacher/courses", route => route.fulfill({ json: fixtures["teacher.courses.get"] }));
  await page.goto(`${newPath}?kolegij=${course.id}`);
  const form = page.locator('[data-task-step="form"]');
  const summary = form.locator("#zs-3");
  await summary.click();
  await expect(form.locator("details[open] #zs-3")).toBeVisible();
  expect(await form.evaluate(el => getComputedStyle(el).animationName)).toBe("none");
  expect(await summary.evaluate(el => parseFloat(getComputedStyle(el, "::after").transitionDuration))).toBeLessThan(0.01);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await summary.click();
  await expect(form.locator("details[open] #zs-3")).toHaveCount(0);
});

test("direct teacher assignment link shows a read-only notice without student actions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await teacherSession(page);
  const methods: string[] = [];
  await page.route(assignmentApi, route => {
    methods.push(route.request().method());
    return route.fulfill({ json: current });
  });
  await page.goto(teacherPath);
  await expect(page.getByRole("heading", { name: current.title, level: 1 })).toBeVisible();
  await expect(page.getByText(current.instructions, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Predaje zadatka", exact: true })).toHaveAttribute("href", teacherPath + "/predaje");
  await expect(page.getByRole("link", { name: "Uredi zadatak", exact: true })).toHaveAttribute("href", teacherPath + "/uredi");
  await expect(page.getByText("Potvrdi i otvori editor")).toHaveCount(0);
  expect(methods.length).toBeGreaterThan(0);
  expect(methods.every(method => method === "GET")).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
