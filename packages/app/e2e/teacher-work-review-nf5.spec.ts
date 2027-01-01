// WEB-NF5-PREGLED (NF-5 PG-3, PG-5, PG-7, PG-9): "Pregled rada", against a fake institution server.
// Invented work, student and course only; no request leaves the browser.

import { expect, test, type Page } from "./fixtures/test";

import { assignmentId, documentId, profileBody, receiptPath, signed, studentId } from "./fixtures/confirmed-review";

import { axe, setTheme } from "./a11y/check";
import { reviewMessages as t } from "../src/host/teacher/work/review/messages.hr";
import { markedTextMessages as markedText } from "../src/host/shared/provenance/text-messages.hr";
import { pgMessages as p } from "../src/host/teacher/work/review/pg-messages.hr";

const previousId = "rad-izmisljeni-prethodni";
const review = `/aplikacija/nastavnik/rad/${documentId}/pregled`;
const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 0, items: [] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, listed: [{ at: { from: "2026-11-10T09:40:00.000Z", to: "2026-11-10T09:40:00.000Z" }, characters: 420, origin: "not_observed" }], smallerCount: 1 },
  gaps: { evidenceKind: "observed", items: [] },
  recordState: "complete",
};
const FINDING = {
  segmentRef: "odsjecak-1", conversationId: "00000000-0000-4000-8000-0000000000c1", messageId: "00000000-0000-4000-8000-0000000000f1",
  runWords: 12, recordedAt: "2026-11-01T10:00:00.000Z", attachedAt: "2026-11-02T10:00:00.000Z", explanation: null,
};

async function fakeServer(page: Page) {
  let detailsFail = false;
  let seenItems: { kind: string; id: string; firstSeenAt: string }[] = [{ kind: "comment", id: "00000000-0000-4000-8000-0000000000a6", firstSeenAt: "2026-11-12T11:00:00.000Z" }];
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
      case "/api/v1/process-summary/details": return detailsFail ? route.fulfill({ status: 503, json: { error: "unavailable" } })
        : route.fulfill({ json: { summary: SUMMARY, activeEditingMinutes: 12, keyEvents: [{ kind: "ai-transfer", at: { from: "2026-11-10T09:10:00.000Z", to: "2026-11-10T09:10:00.000Z" } }] } });
      case `/api/v1/works/${documentId}/interview`: return route.fulfill({ json: {
        invitedAt: null, heldOn: null, questions: [], explanations: [], appointment: null,
      } });
      case `/api/v1/works/${documentId}/event-disputes`: return route.fulfill({ json: { disputes: [{ disputeId: "00000000-0000-4000-8000-0000000000d1", kind: "dispute", eventId: "paste.1", text: "Ogledno objašnjenje studenta.", createdAt: "2026-11-11T10:00:00.000Z" }] } });
      case `/api/v1/works/${documentId}/comment-drafts`: return route.fulfill({ json: { drafts: [{ threadId: "00000000-0000-4000-8000-0000000000a9", commentId: "00000000-0000-4000-8000-0000000000a8", position: 1, text: "Ogledni nacrt.", anchor: null, state: "open", createdWindow: "2026-11-12T12:00:00.000Z" }] } });
      case `/api/v1/works/${documentId}/origin-thresholds/v2`: return route.fulfill({ json: { comparison: [{ origin: "pasted_unknown", state: "for_review", measuredPercent: 10, thresholdPercent: 5 }] } });
      case `/api/v1/works/${documentId}/assistant-match`: return route.fulfill({ json: { findings: [FINDING] } });
      case "/api/v1/comments/list": return route.fulfill({ json: { comments: [{
        threadId: "00000000-0000-4000-8000-0000000000a7", commentId: "00000000-0000-4000-8000-0000000000a6", position: 1, authorRole: "teacher", isOwn: true,
        body: "Ogledni komentar.", anchor: null, state: "open", createdWindow: "2026-11-12T10:00:00.000Z", deletedWindow: null, revision: 1 }] } });
      case `/api/v1/works/${documentId}/seen-by-student`: return route.fulfill({ json: { items: seenItems } });
      case `/api/v1/works/${documentId}/origin-composition/v2`: return route.fulfill({ json: { parts: [
        { kind: "typed", percent: 86, characters: 860, changes: 86 }, { kind: "assistant_inserted", percent: 0, characters: 0, changes: 0 }, { kind: "assistant_match", percent: 4, characters: 40, changes: 4 },
        { kind: "imported_file", percent: 0, characters: 0, changes: 0 }, { kind: "pasted_known", percent: 0, characters: 0, changes: 0 }, { kind: "pasted_unknown", percent: 10, characters: 100, changes: 10 },
        { kind: "unknown_input", percent: 0, characters: 0, changes: 0 },
      ], basis: { characters: 1000, changes: 100 } } });
      case `/api/v1/teacher/assignments/${assignmentId}/students/${studentId}/declaration-v3`:
        return route.fulfill({ json: { state: "none", payload: null, declarationSha256: null } });
      default: return route.fallback();
    }
  });
  return { clearSeen: () => { seenItems = []; }, failDetails: () => { detailsFail = true; }, recoverDetails: () => { detailsFail = false; } };
}

test("PG-3: every share carries what it means, what it does not and „nije dokaz autorstva”; the help is closed", async ({ page }) => {
  await fakeServer(page);
  await page.goto(`${review}?kartica=podrijetlo`);
  const section = page.locator('[data-nf5="PG-3"]');
  await expect(section.getByRole("heading", { name: p.compositionHeading })).toBeVisible();
  await expect(section.locator("tbody tr")).toHaveCount(3);
  await expect(section.locator("tbody tr").filter({ hasText: p.notProof })).toHaveCount(3);
  await expect(section.getByText(p.unknownNotice)).toBeVisible();
  await expect(section.locator("details")).not.toHaveAttribute("open", "");
  await section.getByText(p.helpSummary).focus();
  await page.keyboard.press("Enter");
  await expect(section.locator("details")).toHaveAttribute("open", "");
});

test("PG-5: the important places list, with no automatic playback; without the details it is never „nema”", async ({ page }) => {
  const { failDetails } = await fakeServer(page);
  failDetails();
  await page.goto(`${review}?kartica=reprodukcija`);
  const section = page.locator('[data-nf5="PG-5"]');
  await expect(section.locator("[data-details-unavailable]")).toBeVisible();
  await expect(section.getByText(p.placesNone)).toHaveCount(0);
  await expect(section.getByText("Lijepljenje, 420 znakova")).toBeVisible();
  await expect(section.locator("[aria-live]")).toHaveCount(0);
  await expect(section.getByRole("link", { name: p.placesJump })).toHaveAttribute("href", `/aplikacija/nastavnik/rad/${documentId}/reprodukcija?iz=review&mjesto=2026-11-10T09%3A40%3A00.000Z`);
});

test("PG-5: with the details the transfer from the Asistent is listed too", async ({ page }) => {
  await fakeServer(page);
  await page.goto(`${review}?kartica=reprodukcija`);
  await expect(page.locator('[data-nf5="PG-5"] tbody tr')).toHaveCount(2);
  await expect(page.locator('[data-nf5="PG-5"]').getByText(p.transfer)).toBeVisible();
});

test("PG-7: keyboard retry reads the work conversation without resolving the objection", async ({ page }) => {
  await fakeServer(page);
  let failed = true;
  await page.route(`**/api/v1/works/${documentId}/interview`, (route) => failed
    ? route.fulfill({ status: 503, json: { error: "unavailable" } })
    : route.fulfill({ json: {
      invitedAt: "2026-11-12T10:00:00.000Z", heldOn: "2026-11-13", questions: [], explanations: [], appointment: null,
    } }));
  await page.route(`**/api/v1/works/${documentId}/event-disputes`, (route) => route.fulfill({ json: { disputes: [{
    disputeId: "00000000-0000-4000-8000-0000000000d1", kind: "dispute", eventId: "pastes/0",
    text: "Ogledno objašnjenje studenta.", createdAt: "2026-11-11T10:00:00.000Z",
  }] } }));
  await page.goto(`${review}?kartica=podrijetlo`);
  const section = page.locator('[data-nf5="PG-7"]');
  await expect(section.getByText(p.summaryPaste(1))).toBeVisible();
  await expect(section.getByText(p.interviewUnknown)).toBeVisible();
  failed = false;
  await section.getByRole("button", { name: p.retry }).focus();
  await page.keyboard.press("Enter");
  await expect(section.getByText(`${p.interviewHeld} ${p.interviewScope}`)).toBeVisible();
  await expect(section.getByText("Ogledno objašnjenje studenta.")).toBeVisible();
});

test("PG-7: the student's explanation is read before any conclusion, and the finding explanation counted in Karta podrijetla", async ({ page }) => {
  await fakeServer(page);
  await page.goto(`${review}?kartica=podrijetlo`);
  const section = page.locator('[data-nf5="PG-7"]');
  await expect(section.getByText("Ogledno objašnjenje studenta.")).toBeVisible();
  await expect(section.getByText(p.eventOrdinal(1))).toBeVisible();
  await expect(section.locator('[data-missing="finding-explanation"]')).toHaveCount(0);
  await expect(page.locator("[data-assistant-match-explained]")).toHaveText("Objašnjeno 0 od 1");
});

test("PG-9: published comments and drafts marked „nije objavljeno”, read only", async ({ page }) => {
  await fakeServer(page);
  await page.goto(`${review}`);
  const section = page.locator('[data-nf5="PG-9"]');
  await expect(section.locator("tbody tr")).toHaveCount(2);
  await expect(section.getByText(p.givenDraft)).toBeVisible();
  await expect(section.getByText(p.givenPublished)).toBeVisible();
  await expect(section.locator('[data-seen="yes"]')).toHaveText(/Student je vidio,/);
  await expect(section.locator("textarea, input")).toHaveCount(0);
});

test("PG-9: without a seen record it says „Student još nije otvorio”", async ({ page }) => {
  const { clearSeen } = await fakeServer(page);
  clearSeen();
  await page.goto(`${review}`);
  await expect(page.locator('[data-nf5="PG-9"] [data-seen="no"]')).toHaveText(p.seenNot);
});

for (const width of [360, 1280]) {
  // Daniel 9. 12.: the origin map left the live work for "Sažetak procesa"; the summary entry checks it there.
  for (const [view, path] of [
    ["review", review + "?kartica=podrijetlo"],
    ["summary", `/aplikacija/nastavnik/rad/${documentId}/sazetak`],
  ] as const) {
    test(`VIZ-POLIR-3: marked provenance in ${view} fits at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await fakeServer(page);
      const blockId = "00000000-0000-4000-8000-0000000000b2";
      const longText = "OglednaPoveznicaBezRazmaka".repeat(12);
      await page.route(`**/api/v1/works/${documentId}/origin-segments`, (route) => route.fulfill({
        json: { revision: 3, segments: [{ blockId, start: 0, end: longText.length, kind: "pasted_unknown", segmentRef: null }] },
      }));
      await page.route(`**/api/v1/works/${documentId}/versions/3`, (route) => route.fulfill({
        json: { revision: 3, document: JSON.stringify({ schemaVersion: 4, sources: [], nodes: [
          { type: "paragraph", id: blockId, children: [{ type: "text", text: longText, marks: [] }] },
        ] }) },
      }));
      await page.goto(path);
      if (view === "summary") {
        // 3-R11: on a phone the page opens short.
        if (width <= 600) await page.getByRole("button", { name: "Prikaži sve" }).click();
        await page.getByText("Svi podaci", { exact: true }).click();
      }
      const marked = page.locator('[data-marked-text="3"]');
      const sheet = marked.locator("[data-map-text]");
      const text = sheet.locator('[data-kind="pasted_unknown"]');
      const label = sheet.locator("[data-mark-label]");
      await expect(text).toHaveText(longText);
      await expect(label).toHaveText(markedText.markLabel("pasted_unknown", 1));
      const table = marked.getByRole("table", { name: markedText.tableCaption });
      await expect(table.getByRole("row")).toHaveCount(2);
      await marked.getByRole("button", { name: markedText.next }).click();
      await expect(text).toBeFocused();
      const bounds = await sheet.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const furthestRight = (selector: string) => Math.max(
          ...Array.from(element.querySelector(selector)!.getClientRects(), (fragment) => fragment.right),
        );
        return {
          documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          sheetOverflow: element.scrollWidth - element.clientWidth,
          textOverflow: Math.ceil(furthestRight("[data-kind]") - rect.right),
          labelOverflow: Math.ceil(furthestRight("[data-mark-label]") - rect.right),
        };
      });
      console.log(`VIZ-POLIR-3 ${view} ${width}: ${JSON.stringify(bounds)}`);
      expect(bounds.documentOverflow).toBe(0);
      expect(bounds.sheetOverflow).toBe(0);
      expect(bounds.textOverflow).toBeLessThanOrEqual(0);
      expect(bounds.labelOverflow).toBeLessThanOrEqual(0);
    });
  }
}

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    for (const tab of ["tekst", "podrijetlo", "reprodukcija"]) {
      test(`axe: the review tab ${tab} at ${width} px, ${theme} theme`, async ({ page }, info) => {
        await page.setViewportSize({ width, height: 900 });
        await fakeServer(page);
        await page.goto(`${review}?kartica=${tab}`);
        await expect(page.locator(`[data-nf5]:visible`).first()).toBeVisible();
        await expect(page.getByText(/Učitavam/)).toHaveCount(0);
        await setTheme(page, theme);
        await axe(page, info, `pregled-nf5-${tab}-${width}-${theme}`);
        const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(scroll).toBeLessThanOrEqual(0);
      });
    }
  }
}
