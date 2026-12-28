import { startWithEditorPanel } from "./open-editor-panel";
import { NOTICE_TEMPLATE_VERSION } from "../../../src/components/student/obavijest/notice-fingerprint";
// ED-09 (NF2-P9): "Pravila za ovaj zadatak" under the Asistent card and the assignment's instructions in
// "Prije prve rečenice". Invented assignment, invented server: the notice route answers with the policy.
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { clickBarTool } from "./fixtures/bar-tool";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c59";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d49";
const SCOPE = "d".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const INSTRUCTIONS = "Opišite ogledni gradski vrt i navedite tri izvora.";

const noticeBody = (over: Record<string, unknown> = {}) => ({
  assignmentId: ID, versionNo: 1, templateVersion: NOTICE_TEMPLATE_VERSION, title: "Ogledni seminar o gradskim vrtovima",
  instructions: INSTRUCTIONS, workType: "seminar_paper", opensAt: "2025-11-02T08:00:00.000Z",
  dueAt: "2099-12-15T22:59:00.000Z", aiPolicy: "partially_allowed",
  aiPurposes: ["formatting", "proofreading", "literature_search", "translation"], evidenceProfile: "basic",
  wordMin: 1500, wordMax: 3000, readAt: null, acknowledgedAt: "2025-11-03T09:20:00.000Z", ...over,
});

async function server(page: Page, notice: { status?: number; json?: unknown }) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.route(`**/api/v1/student/assignments/${ID}/notice`, (route) =>
    notice.status ? route.fulfill({ status: notice.status, json: {} }) : route.fulfill({ json: notice.json }));
}

async function openRules(page: Page, notice: { status?: number; json?: unknown } = { json: noticeBody() }) {
  await server(page, notice);
  await startWithEditorPanel(page);
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  const mobile = (page.viewportSize()?.width ?? 1280) <= 760;
  const drawer = page.getByRole("dialog", { name: "Bočni panel" });
  if (mobile) {
    const toggle = page.locator('[data-student-dock=""] [data-dock="sources"]');
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(drawer).toBeVisible();
  }
  const tab = (mobile ? drawer : page).getByRole("tab", { name: /^Pomoćnik/ });
  await expect(tab).toBeVisible();
  await tab.focus();
  await page.keyboard.press("Enter");
  await expect(tab).toHaveAttribute("aria-selected", "true");
  // ED-OGL-5 (sample `assistPane`): the panel keeps one row; the rules open in their window.
  await page.locator('[data-entry="assistant-rules"]').click();
  await expect(page.getByRole("dialog", { name: "Pravila za ovaj zadatak" })).toBeVisible();
  const rules = page.locator("[data-assistant-rules]");
  await expect(rules).toBeVisible({ timeout: 15_000 });
  return rules;
}

test.describe("ED-09 Pravila za ovaj zadatak", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("lists the purposes of the notice with a spoken word for each", async ({ page }) => {
    const rules = await openRules(page);
    await expect(rules.getByRole("heading", { name: "Pravila za ovaj zadatak" })).toBeVisible();
    await expect(rules.getByText("Alati su djelomično dopušteni.")).toBeVisible();
    await expect(rules.getByRole("listitem")).toHaveCount(5);
    await expect(rules.getByRole("listitem").filter({ hasText: "transkripcija" })).toContainText("nije dopušteno");
    await expect(rules.getByRole("listitem").filter({ hasText: "prijevod" })).toContainText(", dopušteno");
    await expect(rules.getByText("Alate koje koristite izvan Ducture navedite u izjavi pri predaji.")).toBeVisible();
  });

  test("prohibited says no purpose is allowed", async ({ page }) => {
    const rules = await openRules(page, { json: noticeBody({ aiPolicy: "prohibited", aiPurposes: [] }) });
    await expect(rules.getByText("Alati nisu dopušteni.")).toBeVisible();
    await expect(rules.getByText("Nijedna svrha nije dopuštena.")).toBeVisible();
    await expect(rules.getByRole("listitem")).toHaveCount(0);
  });

  test("an unreadable notice is said honestly, the ways out stay", async ({ page }) => {
    const rules = await openRules(page, { status: 503 });
    await expect(rules.getByText("Pravila zadatka trenutačno se ne mogu učitati.", { exact: false })).toBeVisible();
    await expect(rules.getByRole("link", { name: "Ponovno otvori obavijest zadatka" })).toBeVisible();
  });

  test("the links lead to the notice and to the declaration", async ({ page }) => {
    const rules = await openRules(page);
    await expect(rules.getByRole("link", { name: "Ponovno otvori obavijest zadatka" })).toHaveAttribute("href", `/aplikacija/student/zadatak/${ID}`);
    // ED-12: in the editor the declaration opens its dialog in place; the full page stays one link away.
    await expect(rules.getByRole("button", { name: "Izjava o korištenju alata" })).toHaveAttribute("aria-haspopup", "dialog");
    await expect(rules.getByRole("link", { name: "Uredi izjavu" })).toHaveAttribute("href", `/aplikacija/student/radni-prostor/${ID}/predaja/izjava`);
  });

  test("Prije prve rečenice shows the assignment's instructions", async ({ page }) => {
    await server(page, { json: noticeBody() });
    await page.goto(PATH);
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Prva rečenica" }).click();
    await expect(page.getByRole("dialog")).toContainText(INSTRUCTIONS);
  });

  test("keyboard reaches the notice, the declaration and its page", async ({ page }) => {
    const rules = await openRules(page);
    const link = rules.getByRole("link", { name: "Ponovno otvori obavijest zadatka" });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(rules.getByRole("button", { name: "Izjava o korištenju alata" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(rules.getByRole("link", { name: "Uredi izjavu" })).toBeFocused();
    expect(await hiddenFocus(page)).toEqual([]);
  });

  for (const width of [390, 1280]) {
    for (const theme of ["dark", "light"] as const) {
      test(`axe ${width} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await openRules(page);
        await setTheme(page, theme);
        await axe(page, test.info(), `ed09-pravila-${width}-${theme}`);
      });
    }
  }
});
