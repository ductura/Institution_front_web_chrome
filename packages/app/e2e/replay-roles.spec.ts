import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures/test";
import { buildRecordV4, typeAtV4, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";
import type ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";
import { me } from "./fixtures/me";

const assignmentId = "00000000-0000-4000-8000-0000000000a1";
const courseId = "00000000-0000-4000-8000-0000000000e1";
const workId = V4_DOCUMENT_ID;
const dueAt = "2099-12-15T22:59:00.000Z";
const title = "Sintetična vježba o vrtovima";
const courseName = "Sintetični kolegij";
const vectors = JSON.parse(readFileSync(
  new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8",
)) as typeof ContractVectors;

test.use({ hasTouch: true, isMobile: true });

for (const role of ["student", "teacher"] as const) {
  test(`${role}: open an exact change and rotate the same replay without losing the position`, async ({ page }) => {
    const record = await buildRecordV4([[typeAtV4(1, "Sintetična"), typeAtV4(11, " rečenica.")], [typeAtV4(21, " Još jedna.")]]);
    const profile = vectors.find(v => v.route === "profile.me.get" && v.name === "teacher-without-name")!.response.body;
    await page.route("**/api/v1/me", r => r.fulfill({ json: role === "teacher" ? { ...profile, roles: [role] }
      : me({ roles: [role], institution: { displayName: "Sintetični fakultet" } }) }));
    await page.route("**/api/v1/student/assignments", r => r.fulfill({ json: {
      courses: [{ id: courseId, name: courseName, assignments: [{ id: assignmentId, title, dueAt, noticeFirst: false }] }],
    } }));
    await page.route("**/api/v1/student/assignment-work", r => r.fulfill({ json: {
      assignments: [{ assignmentId, workState: "in_progress" }],
    } }));
    await page.route("**/api/v1/student/works", r => r.fulfill({ json: { works: [{
      workId, assignmentId, assignmentTitle: title, courseId, courseName, academicYear: "2026/2027", dueAt,
      state: "in_progress", revision: 2, submittedAt: null, language: "hr",
    }] } }));
    await page.route("**/api/v1/teacher/access", r => r.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
    await page.route(`**/api/v1/teacher/works/${workId}`, r => r.fulfill({ json: {
      ...vectors.find(v => v.route === "teacher.work.get" && v.name === "middle-work")!.response.body,
      documentId: workId, assignmentId, prevDocumentId: null, nextDocumentId: null,
    } }));
    await page.route("**/api/v1/evidence/replay", r => {
      expect(r.request().postDataJSON()).toEqual({ documentId: workId, from: 0 });
      return r.fulfill({ json: {
        replayFormat: "ductus-evidence-replay-v1", segmentCount: 2, head: record.head,
        from: 0, next: null, startDocument: V4_START_JCS, segments: record.segments, resumeDocuments: {},
      } });
    });
    const path = role === "student" ? `student/radni-prostor/${assignmentId}` : `nastavnik/rad/${workId}`;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/aplikacija/${path}/reprodukcija?promjena=2`);
    const dialog = page.getByRole("dialog", { name: "Reprodukcija cijelog rada" });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    for (const [width, height, size] of [[390,844,46],[844,390,44],[320,568,44],[568,320,44],[1440,900,42]] as const) {
      await page.setViewportSize({ width, height });
      await expect(dialog).toBeInViewport({ ratio: 0.98 });
      const play = dialog.getByRole("button", { name: "Pokreni", exact: true }).first();
      await expect(play).toBeInViewport();
      await expect(play).toHaveCSS("width", `${size}px`);
      await expect(play).toHaveCSS("height", `${size}px`);
      await expect(dialog.getByText("Promjena 2 od 3", { exact: true }).first()).toBeAttached();
      // The SVG is redrawn by ResizeObserver after rotation. Wait for the new tick spacing.
      await expect.poll(() => dialog.locator("#rl-words").evaluate(node => {
        const svg = node.closest("svg");
        return svg !== null && Math.abs(svg.viewBox.baseVal.width - svg.getBoundingClientRect().width) <= 1;
      })).toBe(true);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      await page.screenshot({ path: `test-results/editor-roles/replay-${role}-${width}.jpg`, quality: 90, animations: "disabled", caret: "hide" });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    const options = dialog.getByRole("button", { name: "Postavke reprodukcije", exact: true });
    await options.tap();
    const settings = dialog.getByRole("dialog", { name: "Postavke reprodukcije" });
    await expect(settings.getByRole("switch", { name: "Zastani na oznakama", exact: true })).toBeInViewport();
    await page.screenshot({ path: `test-results/editor-roles/postavke-${role}-320.jpg`, quality: 90, animations: "disabled", caret: "hide" });
    await settings.getByRole("button", { name: "Zatvori", exact: true }).tap();
    await expect(settings).toBeHidden();
    const scope = dialog.getByRole("combobox", { name: "Odaberi opseg reprodukcije" });
    await expect(scope).toBeInViewport();
    const paragraph = await scope.locator('option[value^="p:"]').first().getAttribute("value");
    expect(paragraph).toBeTruthy();
    await scope.selectOption(paragraph!);
    await expect(scope).toHaveValue(paragraph!);
    await scope.selectOption("");
    const row = dialog.locator("[data-rp-mobile-row]");
    const compare = row.locator("button[aria-pressed]");
    await compare.tap();
    await expect(compare).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: `test-results/editor-roles/usporedba-${role}-320.jpg`, quality: 90, animations: "disabled", caret: "hide" });
    await compare.tap();
    await expect(compare).toHaveAttribute("aria-pressed", "false");
    await row.getByRole("button", { name: "Otvori tijek pisanja", exact: true }).tap();
    const close = dialog.getByRole("button", { name: "Zatvori tijek pisanja" });
    await expect(close).toBeInViewport();
    await page.screenshot({ path: `test-results/editor-roles/tijek-${role}-320.jpg`, quality: 90, animations: "disabled", caret: "hide" });
    await page.setViewportSize({ width: 932, height: 430 });
    await expect(dialog.locator("[data-rp-drawer]")).not.toHaveAttribute("data-open", "");
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(close).toBeHidden();
    await expect(dialog.getByText("Promjena 2 od 3", { exact: true }).first()).toBeAttached();
    await row.getByRole("button", { name: "Otvori tijek pisanja", exact: true }).tap();
    await close.tap();
    await expect(close).toBeHidden();
    await dialog.getByRole("button", { name: "Pokreni", exact: true }).first().tap();
    await expect(dialog.getByText("Promjena 3 od 3", { exact: true }).first()).toBeAttached();
    await dialog.getByRole("button", { name: "Zatvori", exact: true }).first().tap();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Reproduciraj cijeli rad" })).toBeVisible();
  });
}
