// NF-S-EVID-IZVOZ-WEB: before submission the student writes, opens "Izvezi ▾ → Preuzmi svoju evidenciju", downloads
// evidencija-rada.zip (kept only under the server's fingerprint) and checks the downloaded file in the browser. The text
// says the export is no submission and nije dokaz autorstva. Invented assignment, invented server, invented export
// signed in the test with a key made there.
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { pickAllTool } from "./fixtures/bar-tool";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { evidenceExportText as t, exportCheckText as c } from "../src/host/student/evidence/messages.hr";
import { exportFixture } from "../src/host/student/evidence/export.fixture";
import { SCREENS } from "./a11y/screens";
import { otvori } from "./viz/otvori";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5a";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d4a";
const SCOPE = "c".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page, sha?: (real: string) => string) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o kompostu", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  const { zip } = await exportFixture();
  const real = Buffer.from(await crypto.subtle.digest("SHA-256", zip)).toString("hex");
  const asked: string[] = [];
  await page.route("**/api/v1/student/works/*/evidence-export", (route) => {
    asked.push(route.request().method());
    return route.fulfill({
      status: 200, body: Buffer.from(zip),
      headers: {
        "content-type": "application/zip", "content-disposition": "attachment; filename=\"evidencija-rada.zip\"",
        "cache-control": "private, no-store", "x-content-sha256": sha ? sha(real) : real,
      },
    });
  });
  return { real, asked };
}

async function openEditor(page: Page) {
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Ogledna rečenica o kompostu.");
}

async function openEvidence(page: Page) {
  const exportMenu = page.getByRole("button", { name: "Izvezi ▾" });
  if (await exportMenu.isVisible()) {
    await exportMenu.click();
    await page.getByRole("menuitem", { name: /^Preuzmi svoju evidenciju/u }).click();
  } else {
    await pickAllTool(page, /^Izvoz rada\b/u);
    await page.getByRole("dialog", { name: "Izvoz rada", exact: true }).getByRole("button", { name: /^Preuzmi svoju evidenciju/u }).click();
  }
  const dialog = page.getByRole("dialog", { name: t.start });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("NF-S-EVID-IZVOZ-WEB Preuzmi svoju evidenciju", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("write, export before submission, then check the downloaded file in the browser", async ({ page }, info) => {
    const { real, asked } = await server(page);
    await openEditor(page);
    const dialog = await openEvidence(page);
    await expect(dialog.getByText(t.notSubmission)).toBeVisible();
    await expect(dialog.getByText(t.notProof)).toBeVisible();
    expect(asked).toEqual([]);

    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: t.start }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("evidencija-rada.zip");
    const saved = info.outputPath("evidencija-rada.zip");
    await file.saveAs(saved);
    expect(asked).toEqual(["GET"]);
    await expect(dialog.getByTestId("evidence-export-result")).toContainText(t.done);
    await expect(dialog.getByTestId("evidence-export-result")).toContainText(real.slice(0, 4));

    await dialog.getByLabel(c.pick).setInputFiles(saved);
    const verdict = dialog.getByTestId("export-check-result");
    await expect(verdict).toHaveAttribute("data-kind", "verified");
    await expect(verdict).toContainText(c.verified(2));
    // The work stays unsubmitted: the export sent nothing but the one GET.
    expect(asked).toEqual(["GET"]);
  });

  test("bytes under another fingerprint are not downloaded", async ({ page }) => {
    await server(page, () => "0".repeat(64));
    await openEditor(page);
    const dialog = await openEvidence(page);
    let downloaded = false;
    page.on("download", () => { downloaded = true; });
    await dialog.getByRole("button", { name: t.start }).click();
    await expect(dialog.getByRole("alert")).toContainText(t.mismatch);
    expect(downloaded).toBe(false);
  });

  test("a file that is no export is said so", async ({ page }, info) => {
    await server(page);
    await openEditor(page);
    const dialog = await openEvidence(page);
    const other = info.outputPath("nije-izvoz.zip");
    await (await import("node:fs/promises")).writeFile(other, "PK ogledno, nije izvoz");
    await dialog.getByLabel(c.pick).setInputFiles(other);
    await expect(dialog.getByTestId("export-check-result")).toHaveText(c.notExport);
  });
});

// The provenance page of a submitted work ("puno" scenario) offers the same export and the same file check.
test("NF-S-EVID-IZVOZ-WEB on Podrijetlo teksta: export and check the downloaded file", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const screen = SCREENS.find((s) => s.name === "student: podrijetlo teksta")!;
  await otvori(page, screen, "puno");
  const { zip } = await exportFixture();
  const real = Buffer.from(await crypto.subtle.digest("SHA-256", zip)).toString("hex");
  const asked: string[] = [];
  // Registered after the scenario's server, so it answers first (Playwright matches the latest route first).
  await page.route("**/api/v1/student/works/*/evidence-export", (route) => {
    asked.push(route.request().method());
    return route.fulfill({
      status: 200, body: Buffer.from(zip),
      headers: { "content-type": "application/zip", "cache-control": "private, no-store", "x-content-sha256": real },
    });
  });
  const section = page.locator("[data-evidence-export]");
  await expect(section.getByText(t.notSubmission)).toBeVisible();
  await expect(section.getByText(t.notProof)).toBeVisible();
  expect(asked).toEqual([]);
  const download = page.waitForEvent("download");
  await section.getByRole("button", { name: t.start }).click();
  const saved = info.outputPath("evidencija-rada.zip");
  await (await download).saveAs(saved);
  expect(asked).toEqual(["GET"]);
  await expect(section.getByTestId("evidence-export-result")).toContainText(t.done);
  await section.getByLabel(c.pick).setInputFiles(saved);
  await expect(section.getByTestId("export-check-result")).toHaveAttribute("data-kind", "verified");
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`NF-S-EVID-IZVOZ-WEB dialog: a11y ${width} ${theme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await server(page);
      await openEditor(page);
      await setTheme(page, theme);
      const dialog = await openEvidence(page);
      const download = page.waitForEvent("download");
      await dialog.getByRole("button", { name: t.start }).click();
      const saved = info.outputPath("evidencija-rada.zip");
      await (await download).saveAs(saved);
      await dialog.getByLabel(c.pick).setInputFiles(saved);
      await expect(dialog.getByTestId("export-check-result")).toHaveAttribute("data-kind", "verified");
      await axe(page, info, `evidencija-izvoz-${width}-${theme}`);
      expect(await hiddenFocus(page)).toEqual([]);
    });
  }
}
