// NF-A-MENTOR-PRIJENOS-WEB: /ustanova/korisnici over a fake institution server (page.route).
// Main flow: the administrator revokes a teacher role, sees what the person still holds, chooses the new mentor and confirms
// the transfer (nothing moves before the confirmation), then decides one temporary substitution request. axe at both steps.
// Invented data only; the administrator sees people, kinds of work and dates, never the content of a work.
import AxeBuilder from "@axe-core/playwright";
import { settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = me({ roles: ["institution_admin"], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const OLD = "a2074000-0000-4000-8000-000000000001";
const NEW = "a2074000-0000-4000-8000-000000000002";
const SUB = "a2074000-0000-4000-8000-000000000003";
const ROLES = { pending: [], confirmed: [
  { personId: OLD, name: { givenName: "Marko", familyName: "Ogledni" }, confirmedAt: "2026-12-01T10:00:00.000Z", forReview: false },
  { personId: NEW, name: { givenName: "Ivo", familyName: "Primjer" }, confirmedAt: "2026-12-01T10:00:00.000Z", forReview: false },
] };
const OPEN = {
  mentorships: [{ mentorshipId: SUB, workType: "master_thesis", startedAt: "2026-12-01T10:00:00.000Z" }],
  committees: [{ documentId: "doc-1", role: "chair" }],
  courses: [{ courseId: SUB, name: "Ogledni kolegij", academicYear: "2026/2027", holder: true }],
};
const request = {
  substitutionId: SUB, part: "admin", mentorshipId: OLD, assignmentId: null, studentId: null, workType: "bachelor_thesis", mentorId: OLD,
  mentorName: { givenName: "Marko", familyName: "Ogledni" }, substituteId: NEW, substituteName: { givenName: "Ivo", familyName: "Primjer" },
  startsAt: "2026-12-20T00:00:00.000Z", endsAt: "2026-12-27T00:00:00.000Z", status: "pending", proposedAt: "2026-12-10T10:00:00.000Z", decidedAt: null, endedAt: null,
};

type Fake = { transfers: unknown[]; decisions: unknown[]; moved: boolean; decided: boolean };
async function fakeServer(page: Page, fake: Fake) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/institution/teachers", (route) => route.fulfill({ json: ROLES }));
  await page.route("**/api/v1/institution/teachers/*/role-revocation", (route) => route.fulfill({ json: { revoked: true, pendingTransfer: OPEN } }));
  await page.route("**/api/v1/institution/teachers/*/mentorship-transfer", async (route) => {
    if (route.request().method() === "POST") {
      fake.transfers.push(JSON.parse(route.request().postData() ?? "null"));
      fake.moved = true;
      return route.fulfill({ json: { transferId: SUB, mentorships: 1, committees: 1 } });
    }
    return route.fulfill({ json: { ...OPEN, mentorships: fake.moved ? [] : OPEN.mentorships, committees: fake.moved ? [] : OPEN.committees } });
  });
  await page.route("**/api/v1/institution/admin/appointments", (route) => route.fulfill({ json: { entries: [] } }));
  await page.route("**/api/v1/mentor-substitutions", (route) => route.fulfill({ json: { substitutions: fake.decided ? [] : [request] } }));
  await page.route("**/api/v1/institution/mentor-substitutions/*/decision", (route) => {
    const sent = JSON.parse(route.request().postData() ?? "null") as { decision: string };
    fake.decisions.push(sent);
    fake.decided = true;
    return route.fulfill({ json: { substitutionId: SUB, status: sent.decision === "decline" ? "declined" : "scheduled" } });
  });
}
// Measured once the entrance has settled: colours caught halfway through a fade are not the screen's contrast.
const serious = async (page: Page) => {
  await settle(page);
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
};

test("revoke, transfer to a new mentor after confirmation, then confirm a substitution request", async ({ page }) => {
  const fake: Fake = { transfers: [], decisions: [], moved: false, decided: false };
  await fakeServer(page, fake);
  await page.goto("/aplikacija/ustanova/korisnici");

  await expect(page.getByRole("heading", { level: 2, name: "Zahtjevi za privremenu zamjenu mentora" })).toBeVisible();
  await page.getByRole("button", { name: "Proširi sve" }).click();
  await page.getByRole("button", { name: /^Više za (?!zamjenu)/ }).first().click();
  await page.getByRole("button", { name: "Opozovi ulogu" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Opozovi ulogu" }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Prijenos obveza" })).toBeVisible();
  await expect(page.getByText("Diplomski rad, od")).toBeVisible();
  expect(await serious(page)).toEqual([]);
  await page.getByLabel("Novi mentor").selectOption(NEW);
  await page.getByRole("button", { name: "Prenesi mentorstva" }).click();
  expect(fake.transfers).toEqual([]);
  await page.getByRole("dialog").getByRole("button", { name: "Prenesi", exact: true }).click();
  await expect(page.getByText("Preneseno: mentorstva 1, mjesta u povjerenstvima 1.")).toBeVisible();
  expect(fake.transfers).toEqual([{ toTeacherId: NEW }]);

  await page.getByRole("button", { name: "Potvrdi zamjenu za Marko Ogledni" }).click();
  await expect(page.getByText("Zamjena je potvrđena.")).toBeVisible();
  expect(fake.decisions).toEqual([{ decision: "confirm" }]);
  await expect(page.getByText("Nema zahtjeva za privremenu zamjenu koji čekaju odluku.")).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

// "Više" opens in the page, so the motion is on here: the rows below have to end where the open panel puts them.
for (const width of [1440, 400]) {
  test(`declining at ${width}: "Više" opens under its button, moves the next row, and the refusal waits for the confirmation`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width, height: 800 });
    const fake: Fake = { transfers: [], decisions: [], moved: false, decided: false };
    await fakeServer(page, fake);
    await page.goto("/aplikacija/ustanova/korisnici");
    const more = page.getByRole("button", { name: "Više za zamjenu: Marko Ogledni" });
    const panel = page.getByRole("group", { name: "Više za zamjenu: Marko Ogledni" });
    const decline = page.getByRole("button", { name: "Odbij zamjenu za Marko Ogledni" });
    const row = page.getByRole("listitem").filter({ has: more });
    const boxOf = async (what: typeof more) => (await what.boundingBox())!;
    await more.focus();
    await settle(page);
    await expect(panel).toBeHidden();
    const closed = await boxOf(row);
    await page.keyboard.press("Enter");

    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(decline).toBeVisible();
    await settle(page);
    const [at, button, grown] = [await boxOf(panel), await boxOf(more), await boxOf(row)];
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.x + at.width).toBeLessThanOrEqual(width);
    // Under its button, close to it, and inside its own row, which grew by the panel: nothing is covered.
    expect(at.y).toBeGreaterThanOrEqual(button.y + button.height);
    expect(at.y - button.y - button.height).toBeLessThanOrEqual(16);
    expect(at.y + at.height).toBeLessThanOrEqual(grown.y + grown.height);
    expect(grown.height - closed.height).toBeGreaterThanOrEqual(at.height - 8);
    expect((await boxOf(decline)).height).toBeGreaterThanOrEqual(44);
    expect(await serious(page)).toEqual([]);

    await page.keyboard.press("Tab");
    await expect(decline).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await expect(panel).toBeHidden();
    await settle(page);
    expect((await boxOf(row)).height).toBeCloseTo(closed.height, 0);

    await page.keyboard.press("Enter");
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(decline).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Odbiti zamjenu?" })).toBeVisible();
    expect(await serious(page)).toEqual([]);
    expect(fake.decisions).toEqual([]);
    await dialog.getByRole("button", { name: "Odustani" }).click();
    await expect(dialog).toBeHidden();
    await expect(more).toBeFocused();
    expect(fake.decisions).toEqual([]);

    await more.click();
    await decline.click();
    await dialog.getByRole("button", { name: "Odbij zamjenu" }).click();
    await expect(page.getByText("Zamjena je odbijena.")).toBeVisible();
    expect(fake.decisions).toEqual([{ decision: "decline" }]);
  });
}
