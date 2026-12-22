// FUN-PLANER-WEB-ZADATAK meduroci-uredivanje-nastavnik: the teacher sets three milestones on the assignment's edit
// page, they stay after a reload, and axe passes at 1250 and 400 px. The institution server is faked per test over
// the shared contract defaults, with a list that the fake keeps; invented data only.
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";

import { messagesHr } from "../../../src/lib/i18n/messages.hr";
import { me } from "./fixtures/me";

const K1 = "6b1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e11";
const A1 = "6b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const COURSE = {
  id: K1, name: "Ogledni kolegij međuroka", academicYear: "2026/2027", aiPolicy: "partially_allowed",
  assignments: [{ id: A1, title: "Ogledni seminar", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2099-12-15T22:59:00.000Z", currentVersion: 1, enrolledStudents: 1 }],
};

type Stored = { id: string; title: string; description: string; dueAt: string };

async function teacher(page: Page, answer: { get?: number; put?: (list: Stored[]) => { status: number; body: unknown } | null } = {}) {
  let stored: Stored[] = [];
  let ids = 0;
  const puts: unknown[] = [];
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me({
    roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" },
  }))));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [COURSE] })));
  await page.route(`**/api/v1/institution/assignments/${A1}`, (route) => route.fulfill(json({
    assignmentId: A1, courseId: K1, versionNo: 1, title: "Ogledni seminar", instructions: "", workType: "seminar_paper",
    opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2099-12-15T22:59:00.000Z", aiPolicy: "partially_allowed", aiPurposes: ["literature_search"],
    evidenceProfile: "basic", importAllowed: false, wordMin: null, wordMax: null,
  })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/milestones`, (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill(answer.get === undefined || answer.get === 200 ? json({ milestones: stored }) : json({ error: "x" }, answer.get));
    }
    const sent = route.request().postDataJSON() as { milestones: Omit<Stored, "id">[] & { id?: string }[] };
    puts.push(sent);
    const next: Stored[] = (sent.milestones as (Omit<Stored, "id" | "description"> & { id?: string; description?: string })[])
      .map((m) => ({ id: m.id ?? `7b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c${String(++ids).padStart(2, "0")}`, title: m.title, description: m.description ?? "", dueAt: m.dueAt }));
    const override = answer.put?.(next) ?? null;
    if (override !== null) return route.fulfill(json(override.body, override.status));
    stored = next;
    return route.fulfill(json({ milestones: stored }));
  });
  return { puts, stored: () => stored };
}

const section = (page: Page) => page.getByRole("region", { name: "Međurokovi" });
/** One milestone card, found by its exact title. */
const line = (page: Page, title: string) =>
  section(page).getByRole("listitem").filter({ has: page.getByText(title, { exact: true }) });

async function addLine(page: Page, title: string, description: string, day: string) {
  await section(page).getByRole("button", { name: "Dodaj međurok" }).click();
  const dialog = page.getByRole("dialog", { name: "Novi međurok" });
  await dialog.getByLabel("Naslov").fill(title);
  await dialog.getByLabel("Opis (neobavezno)").fill(description);
  await dialog.getByLabel("Rok").fill(day);
  await dialog.getByLabel("Rok").press("Enter");
  await dialog.getByRole("button", { name: "Primijeni" }).click();
  await expect(dialog).toHaveCount(0);
}

test("the teacher sets three milestones and they stay after a reload; axe at 1250 and 400 px", async ({ page }, info) => {
  const fake = await teacher(page);
  await page.setViewportSize({ width: 1250, height: 900 });
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Međurokovi" }).click();
  await expect(section(page).getByText("Zadatak nema međurokova")).toBeVisible();
  await expect(section(page).getByText("Međurokove vide studenti zadatka i nastavnici.")).toBeVisible();
  await expect(section(page).getByRole("button", { name: "Spremi međurokove" })).toHaveCount(0);

  await addLine(page, "Nacrt rada", "Prvi dio", "10. 11. 2099.");
  await addLine(page, "Prva verzija", "", "1. 12. 2099.");
  await addLine(page, "Konačna verzija", "Za pregled", "10. 12. 2099.");
  await expect(section(page).getByRole("listitem")).toHaveCount(3);
  // By keyboard: expand a stage, move the last line up, then back down.
  await line(page, "Konačna verzija").locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(line(page, "Konačna verzija").getByText("Za pregled")).toBeVisible();
  await section(page).getByRole("button", { name: "Pomakni gore: Konačna verzija" }).focus();
  await page.keyboard.press("Enter");
  await expect(section(page).getByRole("listitem").nth(1)).toContainText("Konačna verzija");
  await section(page).getByRole("button", { name: "Pomakni dolje: Konačna verzija" }).click();

  for (const width of [1250, 400]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `meduroci-${width}-${theme}`);
    }
  }
  await page.setViewportSize({ width: 1250, height: 900 });

  await section(page).getByRole("button", { name: "Spremi međurokove" }).click();
  await expect(section(page).getByText("Međurokovi su spremljeni na poslužitelju.")).toBeVisible();
  expect(fake.stored().map((m) => m.title)).toEqual(["Nacrt rada", "Prva verzija", "Konačna verzija"]);

  await page.reload();
  await page.locator("details[data-setting] > summary").filter({ hasText: "Međurokovi" }).click();
  await expect(section(page).getByRole("listitem")).toHaveCount(3);
  await expect(line(page, "Nacrt rada")).toBeVisible();
  await expect(line(page, "Prva verzija")).toBeVisible();
  await expect(line(page, "Konačna verzija")).toBeVisible();
});

test("milestone dates follow the new assignment version without a reload", async ({ page }) => {
  const fake = await teacher(page);
  const { assignment, newVersion } = messagesHr.teacher;
  const opensAt = "2099-12-01T08:00:00.000Z";
  const dueAt = "2099-12-20T16:00:00.000Z";
  await page.route(`**/api/v1/institution/assignments/${A1}/versions`, async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toMatchObject({ expectedVersion: 1, opensAt, dueAt });
    await route.fulfill(json({ assignmentId: A1, versionNo: 2 }, 201));
  });

  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Međurokovi" }).click();
  await page.getByLabel(assignment.opensAt, { exact: true }).fill("1. 12. 2099. 09:00");
  await page.getByLabel(assignment.dueAt, { exact: true }).fill("20. 12. 2099. 17:00");
  await page.getByRole("button", { name: newVersion.publish.replace("{n}", "2") }).click();
  const confirm = page.getByRole("dialog", { name: newVersion.confirm.title.replace("{n}", "2") });
  await confirm.getByRole("button", { name: newVersion.confirm.publish.replace("{n}", "2") }).click();
  await expect(page.getByText(newVersion.published.replace("{n}", "2"), { exact: true })).toBeVisible();

  await addLine(page, "Završna verzija", "", "20. 12. 2099.");
  await section(page).getByRole("button", { name: "Spremi međurokove" }).click();
  await expect(section(page).getByText("Međurokovi su spremljeni na poslužitelju.")).toBeVisible();
  expect(fake.stored()).toMatchObject([{ title: "Završna verzija", dueAt }]);

  await line(page, "Završna verzija").locator("summary").click();
  await section(page).getByRole("button", { name: "Uredi: Završna verzija" }).click();
  await expect(page.getByRole("dialog")).toContainText("Rok mora biti između otvaranja zadatka (1. 12. 2099.) i roka zadatka (20. 12. 2099.).");
});

test("a 409 on remove says the stage was submitted and shows the stored list again", async ({ page }) => {
  const fake = await teacher(page, { put: (next) => (next.length < 2 ? { status: 409, body: { error: "conflict" } } : null) });
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Međurokovi" }).click();
  await addLine(page, "Nacrt rada", "", "10. 11. 2099.");
  await addLine(page, "Prva verzija", "", "1. 12. 2099.");
  await section(page).getByRole("button", { name: "Spremi međurokove" }).click();
  await expect(section(page).getByText("Međurokovi su spremljeni na poslužitelju.")).toBeVisible();
  await line(page, "Prva verzija").locator("summary").click();
  await section(page).getByRole("button", { name: "Ukloni: Prva verzija" }).click();
  await expect(line(page, "Prva verzija")).toHaveCount(0);
  await section(page).getByRole("button", { name: "Spremi međurokove" }).click();
  await expect(section(page).getByText("već predana", { exact: false })).toBeVisible();
  await expect(line(page, "Prva verzija")).toBeVisible();
  expect(fake.stored()).toHaveLength(2);
});

test("a read error offers a retry and is not shown as an empty list", async ({ page }) => {
  await teacher(page, { get: 503 });
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Međurokovi" }).click();
  const box = page.getByRole("region", { name: "Međurokovi" });
  await expect(box.getByText("Međurokovi trenutačno nisu dostupni.")).toBeVisible();
  await expect(box.getByRole("button", { name: "Pokušaj ponovno" })).toBeVisible();
  await expect(page.getByText("Zadatak nema međurokova")).toHaveCount(0);
});
