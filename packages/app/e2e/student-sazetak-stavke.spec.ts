// R-110: an invented work and the same revision before and after submission.
import { expect, test } from "./fixtures/test";
import { DOKUMENT_T1, REVIZIJA_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

for (const width of [390, 1440]) {
  test(`R-110: keyboard objection on a summary fact remains beside it on the receipt (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const server = generatedServer("puno");
    const text = "Ogledni kontekst vremena uređivanja.";
    const eventId = `summary/v1/${REVIZIJA_T1}/editing`;
    const mark = { disputeId: "00000000-0000-4000-8000-0000000000d1", createdAt: "2026-11-11T10:00:00.000Z" };
    const writes: unknown[] = [];
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await page.route("**/api/v1/**", (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (path === `/api/v1/works/${DOKUMENT_T1}/event-disputes`) {
        if (req.method() === "POST") {
          writes.push(req.postDataJSON());
          return route.fulfill({ status: 201, json: mark });
        }
        return route.fulfill({ json: { disputes: writes.length ? [{ ...mark, eventId, kind: "dispute", text }] : [] } });
      }
      if (path.endsWith("/process-summary")) return route.fulfill({ json: {
        summaryFormat: "ductus-process-summary-v1", recordState: "complete",
        sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 1,
          items: [{ from: "2026-11-01T08:00:00.000Z", to: "2026-11-01T08:15:00.000Z" }] },
        pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [] },
        gaps: { evidenceKind: "observed", items: [] },
      } });
      const result = server.answer("student", req.method(), path, req.postData() ?? undefined);
      return result === "hang" ? undefined : route.fulfill(result);
    });
    const base = `/aplikacija/student/radni-prostor/${T1}/predaja`;
    await page.goto(`${base}/pregled`);
    const label = `Trajanje sesija (verzija ${REVIZIJA_T1})`;
    const group = page.getByRole("group", { name: label, exact: true });
    await expect(group.getByText(label, { exact: true })).toBeVisible();
    await group.getByRole("button", { name: "Ospori opis" }).press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill(text);
    await dialog.getByRole("button", { name: "Pošalji" }).press("Enter");
    await expect(group.getByText(text)).toBeVisible();
    expect(writes).toEqual([expect.objectContaining({ eventId, kind: "dispute", text })]);
    server.answer("student", "POST", "/api/v1/submission/v4", JSON.stringify({ documentId: DOKUMENT_T1, revision: REVIZIJA_T1 }));
    await page.goto(`${base}/potvrda`);
    await page.getByRole("button", { name: "Otvori sažetak procesa" }).press("Enter");
    await expect(group.getByText(text)).toBeVisible();
    await expect(group.getByText(label, { exact: true })).toBeVisible();
    await expect(page.getByText(text, { exact: true })).toHaveCount(1);
    expect(await group.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}
