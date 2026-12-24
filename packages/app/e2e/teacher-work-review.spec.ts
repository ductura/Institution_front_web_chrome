// WEB-NUZ-PG (NF-5 PG-1, PG-4, PG-10, PG-14): "Pregled rada" on next start, against a fake institution server.
// Invented work, student and course only; no request leaves the browser.

import { expect, test, type Page } from "./fixtures/test";

import { assignmentId, documentId, profileBody, receiptPath, signed, studentId } from "./fixtures/confirmed-review";

import { axe, setTheme } from "./a11y/check";
import { reviewMessages as t } from "../src/host/teacher/work/review/messages.hr";
import { rhythmMessages as rhythm } from "../src/host/teacher/review/rhythm/messages.hr";

const previousId = "rad-izmisljeni-prethodni";
const review = `/aplikacija/nastavnik/rad/${documentId}/pregled`;
const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 3, items: [] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, listed: [], smallerCount: 1 },
  gaps: { evidenceKind: "observed", items: [] },
  recordState: "complete",
};
const FINDING = {
  segmentRef: "odsjecak-1", conversationId: "00000000-0000-4000-8000-0000000000c1", messageId: "00000000-0000-4000-8000-0000000000f1",
  runWords: 12, recordedAt: "2026-11-01T10:00:00.000Z", attachedAt: "2026-11-02T10:00:00.000Z", explanation: null,
};

async function fakeServer(page: Page) {
  let matchFails = true;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    switch (path) {
      case "/api/v1/me": return route.fulfill({ json: profileBody });
      case "/api/v1/teacher/access": return route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } });
      case "/api/v1/profile/interface-locale": return route.fulfill({ json: { locale: null } });
      case "/api/v1/teacher/courses": return route.fulfill({ json: { courses: [{
        id: "00000000-0000-4000-8000-0000000000b1", name: "Kolegij A", academicYear: "2026/2027", aiPolicy: "partially_allowed",
        assignments: [{ id: assignmentId, title: "Lokalni mediji", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z",
          dueAt: "2026-11-30T22:59:00.000Z", currentVersion: 1, enrolledStudents: 12 }],
      }] } });
      case receiptPath: return route.fulfill({ json: signed });
      case `/api/v1/teacher/works/${documentId}`: return route.fulfill({ json: {
        documentId, studentId, studentName: "Student A", assignmentId, state: "predano", prevDocumentId: previousId, nextDocumentId: null,
      } });
      case `/api/v1/teacher/assignments/${assignmentId}/grade`: return route.fulfill({ json: { eligible: true } });
      case "/api/v1/process-summary": return route.fulfill({ json: SUMMARY });
      case "/api/v1/process-summary/details": return route.fulfill({ status: 404, json: { error: "not_found" } });
      // NF-NAS-6B: X and Y as API 1.252.0 sends them.
      case `/api/v1/works/${documentId}/origin-thresholds/v2`: return route.fulfill({ json: { comparison: [
        { origin: "pasted_unknown", state: "for_review", measuredPercent: 10, thresholdPercent: 5 },
      ] } });
      case `/api/v1/works/${documentId}/assistant-match`: return matchFails
        ? route.fulfill({ status: 503, json: { error: "unavailable" } })
        : route.fulfill({ json: { findings: [FINDING] } });
      // NF-NAS-6B: the counts and the basis of API 1.252.0; every percent follows from them.
      case `/api/v1/works/${documentId}/origin-composition/v2`: return route.fulfill({ json: { parts: [
        { kind: "typed", percent: 86, characters: 2580, changes: 20 }, { kind: "assistant_inserted", percent: 0, characters: 0, changes: 0 },
        { kind: "assistant_match", percent: 4, characters: 120, changes: 4 }, { kind: "imported_file", percent: 0, characters: 0, changes: 0 },
        { kind: "pasted_known", percent: 0, characters: 0, changes: 0 }, { kind: "pasted_unknown", percent: 10, characters: 300, changes: 6 },
        { kind: "unknown_input", percent: 0, characters: 0, changes: 0 },
      ], basis: { characters: 3000, changes: 30 } } });
      case `/api/v1/teacher/assignments/${assignmentId}/students/${studentId}/declaration-v3`:
        return route.fulfill({ json: { state: "none", payload: null, declarationSha256: null } });
      // NF5-Q4-RITAM-PREGLED: invented bursts, as work.input-rhythm.get gives them.
      case `/api/v1/works/${documentId}/input-rhythm`: return route.fulfill({ json: { bursts: [
        { id: "00000000-0000-4000-8000-000000000b01", gapsMs: [210, 180, 340], recordedAt: "2026-10-20T16:10:00.000Z" },
        { id: "00000000-0000-4000-8000-000000000b02", gapsMs: [95], recordedAt: "2026-10-21T08:05:00.000Z" },
      ] } });
      default: return route.fallback();
    }
  });
  return { recover: () => { matchFails = false; } };
}

test("PG-1/PG-10: the review names the work, keeps the tab across works and says the grade is in Merlin and Studomat", async ({ page }) => {
  await fakeServer(page);
  await page.goto(`${review}?kartica=sazetak`);
  await expect(page.getByRole("heading", { level: 1, name: "Student A, Seminarski rad „Lokalni mediji”" })).toBeVisible();
  await expect(page.getByText("Kolegij A, zadatak „Lokalni mediji”")).toBeVisible();
  await expect(page.getByText(t.gradeExternal)).toBeVisible();
  await expect(page.getByRole("tab", { name: t.tabSummary })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("link", { name: t.prev })).toHaveAttribute("href", `/aplikacija/nastavnik/rad/${previousId}/pregled?kartica=sazetak`);
  await expect(page.getByRole("link", { name: t.backToTask })).toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${assignmentId}/predaje`);
  // Keyboard: the tab list is one stop; arrows move and open.
  await page.getByRole("tab", { name: t.tabSummary }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: t.tabOrigin })).toBeFocused();
  await expect(page.getByRole("tab", { name: t.tabOrigin })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(`${review}?kartica=podrijetlo`);
  await expect(page.getByRole("link", { name: t.prev })).toHaveAttribute("href", `/aplikacija/nastavnik/rad/${previousId}/pregled?kartica=podrijetlo`);
});

test("PG-4: not given reads apart from an error, and the failed part recovers on its own", async ({ page }) => {
  const { recover } = await fakeServer(page);
  await page.goto(`${review}?kartica=sazetak`);
  const assistant = page.locator('[data-part="pg-assistant"]');
  await expect(assistant).toHaveAttribute("data-state", "notGiven");
  await expect(assistant.getByText(t.notGiven)).toBeVisible();
  await expect(assistant.getByRole("button")).toHaveCount(0);
  const match = page.locator('[data-part="pg-match"]');
  await expect(match.getByRole("alert")).toHaveText(t.partError(t.matchHeading));
  await expect(page.locator('[data-part="pg-rules"]')).toContainText("Zalijepljeno, podrijetlo nepoznato: za pregled, izmjereno 10 % prema pravilu 5 %, nije dokaz autorstva");
  // NF5-Q4: the input rhythm is not read and has no part here.
  await expect(page.locator('[data-part="pg-rhythm"]')).toHaveCount(0);
  recover();
  await match.getByRole("button", { name: t.retry }).click();
  await expect(match).toHaveAttribute("data-state", "ready");
  await expect(match).toContainText(/4 % svih zabilježenih unosa u radu, 120 od 3\s000 znakova, nije dokaz autorstva/);
  await expect(match).toContainText(t.matchNote);
});

test("the live work links to the review", async ({ page }) => {
  await fakeServer(page);
  await page.goto(`${review}`);
  await expect(page.getByRole("tab", { name: t.tabText })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("link", { name: t.textOpen })).toHaveAttribute("href", `/aplikacija/nastavnik/rad/${documentId}`);
});

test("NF5-Q4: the origin tab shows the raw rhythm, with no measure or verdict", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await fakeServer(page);
  await page.goto(`${review}?kartica=podrijetlo`);
  const part = page.locator('[data-part="rhythm"]');
  await expect(part).toHaveAttribute("data-state", "ready");
  await expect(part.locator("tbody tr")).toHaveCount(2);
  await expect(part).toContainText("nije dokaz autorstva");
  await part.getByText(rhythm.gapsSummary(3)).click();
  await expect(part.getByText("210, 180, 340 ms")).toBeVisible();
  await expect(part).not.toContainText(/medijan|prosje|brzin|sumnj/i);
  for (const theme of ["light", "dark"] as const) {
    await setTheme(page, theme);
    await axe(page, info, `pregled-ritam-390-${theme}`);
  }
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`axe: the review at ${width} px, ${theme} theme`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await fakeServer(page);
      await page.goto(`${review}?kartica=sazetak`);
      await expect(page.locator('[data-part="pg-match"] [role="alert"]')).toBeVisible();
      await setTheme(page, theme);
      await axe(page, info, `pregled-${width}-${theme}`);
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(scroll).toBeLessThanOrEqual(0);
    });
  }
}

test("keeps a deep-linked declaration tab in the strip across phone rotations", async ({ page }) => {
  await fakeServer(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${review}?kartica=izjava`);
  const active = page.getByRole("tab", { name: t.tabDeclaration });
  await expect(active).toHaveAttribute("aria-selected", "true");
  for (const [width, height] of [[390, 844], [844, 390], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => active.evaluate(element => {
      const strip = element.closest('[role="tablist"]')!.getBoundingClientRect();
      const tab = element.getBoundingClientRect();
      return tab.left >= strip.left - 1 && tab.right <= strip.right + 1;
    })).toBe(true);
  }
});

for (const [width, tab, label] of [[320, "izjava", t.tabDeclaration], [1440, "podrijetlo", t.tabOrigin]] as const) {
  test(`review waits for the receipt, then rechecks a returned work on ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await fakeServer(page);
    const work = `/aplikacija/nastavnik/rad/${documentId}`;
    const reads: string[] = [];
    page.on("request", req => {
      const path = new URL(req.url()).pathname;
      if (/\/(declaration-v3|origin-composition\/v2|process-summary|origin-thresholds\/v2|assistant-match)$/.test(path)) reads.push(path);
    });
    let state: "nije_predano" | "predano" | "ceka" = "nije_predano";
    let confirmed = false;
    await page.route(`**/api/v1/teacher/works/${documentId}`, route => route.fulfill({ json: {
      documentId, studentId, studentName: "Student A", assignmentId, state, prevDocumentId: previousId, nextDocumentId: null,
    } }));
    await page.route("**" + receiptPath, route => route.fulfill({ json: confirmed ? signed : { state: "none" } }));
    const retry = page.getByRole("button", { name: t.retry, exact: true });
    const checkClosed = async () => {
      await expect(page.getByText(t.awaitingReceipt, { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: t.textOpen })).toHaveAttribute("href", work);
      await expect(page.locator("[data-review-print], [data-nf5], [role=tab]")).toHaveCount(0);
    };
    await page.goto(`${review}?kartica=${tab}`);
    await checkClosed();
    state = "ceka";
    await page.reload();
    await checkClosed();
    state = "predano";
    await page.reload();
    await checkClosed();
    expect(reads).toEqual([]);
    confirmed = true;
    await retry.click();
    await expect(page.getByRole("tab", { name: label, exact: true })).toHaveAttribute("aria-selected", "true");
    state = "nije_predano";
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await checkClosed();
    await page.getByRole("link", { name: t.textOpen }).click();
    await expect(page).toHaveURL(work);
  });
}
