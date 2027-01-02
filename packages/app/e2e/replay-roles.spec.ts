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
    await page.route(`**/api/v1/works/${workId}/record-state`, r => r.fulfill({
      headers: { "cache-control": "no-store" }, json: { state: "not_submitted", affected: null },
    }));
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
    for (const [width, height, size] of [[390,844,46],[360,800,46],[844,390,44],[320,568,44],[568,320,44],[1440,900,42]] as const) {
      await page.setViewportSize({ width, height });
      await expect(dialog).toBeInViewport({ ratio: 0.98 });
      await expect.poll(() => dialog.locator("footer").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      const play = dialog.getByRole("button", { name: "Pokreni", exact: true }).first();
      await expect(play).toBeInViewport();
      await expect(play).toHaveCSS("width", `${size}px`);
      await expect(play).toHaveCSS("height", `${size}px`);
      await expect(dialog.getByText("Promjena 2 od 3", { exact: true }).first()).toBeAttached();
      // The track of the window fills its row at every size.
      await expect.poll(() => dialog.locator("[data-rp-track]").evaluate(track => {
        const last = [...track.querySelectorAll(".seg")].at(-1)!.getBoundingClientRect();
        return Math.abs(last.right - track.getBoundingClientRect().right) <= 4;
      })).toBe(true);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      await page.screenshot({ path: `test-results/editor-roles/replay-${role}-${width}.jpg`, quality: 90, animations: "disabled", caret: "hide" });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    const options = dialog.getByRole("button", { name: "Postavke", exact: true });
    await options.tap();
    const settings = dialog.getByRole("dialog", { name: "Postavke", exact: true });
    await expect(settings.getByRole("checkbox", { name: "Zastani na oznakama", exact: true })).toBeInViewport();
    await page.screenshot({ path: `test-results/editor-roles/postavke-${role}-320.jpg`, quality: 90, animations: "disabled", caret: "hide" });
    await settings.getByRole("button", { name: "Zatvori prozor", exact: true }).tap();
    await expect(settings).toBeHidden();
    // What is replayed is chosen in its own dialog, on a phone from the button that keeps only its icon and its name.
    const scope = dialog.getByRole("button", { name: /^Što se reproducira: / });
    const choose = async (name: string, said: RegExp) => {
      await scope.tap();
      const choices = dialog.getByRole("dialog", { name: "Što se reproducira", exact: true });
      await expect(choices.getByRole("button", { name })).toBeInViewport();
      await choices.getByRole("button", { name }).tap();
      await expect(choices).toBeHidden();
      await expect(scope).toHaveAccessibleName(said);
    };
    await choose("Samo ovaj odlomak", /: Odlomak 1$/);
    await choose("Cijeli rad", /: Cijeli rad$/);
    const row = dialog.locator("[data-rp-mobile-row]");
    await row.tap();
    // Before and after the change, on the change's own row of the drawer; both keep the same place in the list.
    const compare = dialog.locator("[data-rp-drawer] li").getByRole("button", { name: /^Prikaži stanje (prije|poslije) ove promjene$/ });
    await compare.tap();
    await expect(compare).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: `test-results/editor-roles/usporedba-${role}-320.jpg`, quality: 90, animations: "disabled", caret: "hide" });
    await compare.tap();
    await expect(compare).toHaveAttribute("aria-pressed", "false");
    const close = dialog.getByRole("button", { name: "Zatvori tijek pisanja" });
    await expect(close).toBeInViewport();
    await page.screenshot({ path: `test-results/editor-roles/tijek-${role}-320.jpg`, quality: 90, animations: "disabled", caret: "hide" });
    await page.setViewportSize({ width: 932, height: 430 });
    await expect(dialog.locator("[data-rp-drawer]")).not.toHaveAttribute("data-open", "");
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(close).toBeHidden();
    await expect(dialog.getByText("Promjena 2 od 3", { exact: true }).first()).toBeAttached();
    await row.tap();
    await close.tap();
    await expect(close).toBeHidden();
    await dialog.getByRole("button", { name: "Pokreni", exact: true }).first().tap();
    await expect(dialog.getByText("Promjena 3 od 3", { exact: true }).first()).toBeAttached();
    // The replay was opened by its address, so the way out goes to the work; Escape stays on the page of the replay.
    await expect(dialog.getByRole("link", { name: role === "student" ? "Natrag na rad" : /^Natrag/ })).toHaveAttribute("href", new RegExp(`/aplikacija/${path}$`));
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Reproduciraj cijeli rad" })).toBeVisible();
    // The line of all changes with the marks stands on the page. Its SVG is redrawn by ResizeObserver after rotation.
    await page.locator("details[data-replay-story] > summary").click();
    await page.getByRole("heading", { name: "Crta promjena s oznakama", exact: true }).click();
    for (const [width, height] of [[390, 844], [844, 390], [320, 568], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.locator("#rl-words").evaluate(node => {
        const svg = node.closest("svg");
        const shown = svg?.getBoundingClientRect().width ?? 0;
        return shown > 0 && Math.abs(svg!.viewBox.baseVal.width - shown) <= 1;
      })).toBe(true);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    }
  });
}
