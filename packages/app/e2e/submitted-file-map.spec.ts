// R-94: the map of the submitted file, for the teacher in "Pregled rada" and for the student on the receipt, against a
// fake institution server. The PDF is a real two-page file; every work, person and text is invented.
import { createHash } from "node:crypto";

import { axe, setTheme } from "./a11y/check";
import { documentId, profileBody, receiptPath, revision, signed, studentId, assignmentId } from "./fixtures/confirmed-review";
import { expect, test, type Page } from "./fixtures/test";
import { textPdf } from "./fixtures/text-pdf";
import { FIKSNI_DATUM, T3 } from "../test-fakes/viz-scenariji";
import { submittedFileText as t } from "../src/host/shared/submitted-file-map/messages.hr";
import { generatedServer } from "./viz/server";

const P1 = "00000000-0000-4000-8000-0000000000c1";
const P2 = "00000000-0000-4000-8000-0000000000c2";
const P3 = "00000000-0000-4000-8000-0000000000c3";
const A = "Lokalni mediji prate rad gradskog vijeca i prenose odluke stanovnicima izmisljenog grada.";
const B = "Drugi odlomak opisuje izmisljeni uzorak od dvadeset priloga objavljenih tijekom jednog mjeseca.";
const C = "Zakljucni odlomak sazima nalaze i navodi ogranicenja ovog izmisljenog istrazivanja.";
const paragraph = (id: string, text: string) => ({ type: "paragraph", id, children: [{ type: "text", text, marks: [] }] });
const DOCUMENT = JSON.stringify({ schemaVersion: 3, nodes: [
  { type: "heading", id: "00000000-0000-4000-8000-0000000000c0", level: 1, children: [{ type: "text", text: "Uvod", marks: [] }] },
  paragraph(P1, A), paragraph(P2, B), paragraph(P3, C),
] });
const SUBMITTED = textPdf([["Uvod", A, B], [C]]);
const OTHER = textPdf([["Sasvim drugi izmisljeni rad."]]);
const HASH = createHash("sha256").update(SUBMITTED).digest("hex");
const file = (buffer: Buffer) => ({ name: "rad.pdf", mimeType: "application/pdf", buffer });
const REVIEW = `/aplikacija/nastavnik/rad/${documentId}/pregled?kartica=reprodukcija`;

/** The hashes asked for; the answers of the routes the map reads, and undefined for any other path. */
function mapAnswers(owner: boolean) {
  const asked: string[] = [];
  const answer = (path: string) => {
    const hash = /\/submitted-files\/([^/]+)$/.exec(path)?.[1];
    if (hash !== undefined) {
      asked.push(hash);
      return hash === HASH ? { json: { revision } } : { status: 404, json: { code: "not_found", reason: "other_file" } };
    }
    if (path.endsWith(`/versions/${revision}`) && path.startsWith("/api/v1/works/")) {
      return owner ? { json: { revision, document: DOCUMENT } } : { status: 404, json: { code: "not_found" } };
    }
    if (path.startsWith("/api/v1/teacher/works/") && path.endsWith(`/submission-versions/${revision}`)) {
      return { json: { revision, current: true, round: 1, document: DOCUMENT } };
    }
    return undefined;
  };
  return { asked, answer };
}

async function teacher(page: Page) {
  const map = mapAnswers(false);
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const mine = map.answer(path);
    if (mine) return route.fulfill(mine);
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
        documentId, studentId, studentName: "Student A", assignmentId, state: "predano", prevDocumentId: null, nextDocumentId: null,
      } });
      default: return route.fallback();
    }
  });
  return map.asked;
}

async function student(page: Page) {
  const server = generatedServer("puno");
  const map = mapAnswers(true);
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const mine = map.answer(path);
    if (mine) return route.fulfill(mine);
    const result = server.answer("student", route.request().method(), path);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  return map.asked;
}

const section = (page: Page) => page.locator("[data-submitted-file-map]");

for (const [role, open, url] of [
  ["teacher", teacher, REVIEW],
  ["student", student, `/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`],
] as const) {
  test(`${role}: the map stays closed beside another file and opens beside the submitted one`, async ({ page }) => {
    const asked = await open(page);
    await page.goto(url);
    const map = section(page);
    const input = map.getByLabel(t.pick);
    await input.setInputFiles(file(OTHER));
    await expect(map.getByRole("status").filter({ hasText: t.otherFile })).toBeVisible();
    await expect(map.locator("[data-pdf-page]")).toHaveCount(0);
    await expect(map.getByRole("link")).toHaveCount(0);

    await input.setInputFiles(file(SUBMITTED));
    await expect(map.getByText(t.found(revision))).toBeVisible();
    await expect(map.getByRole("heading", { name: t.onPage(1) })).toBeVisible();
    await expect(map.getByRole("link")).toHaveText([/^2\. odlomak: Lokalni/, /^3\. odlomak: Drugi/]);
    await expect(map.getByText(t.otherFile)).toHaveCount(0);

    await map.getByRole("button", { name: "Sljedeći list" }).or(map.locator("button", { hasText: "→" })).first().click();
    await expect(map.getByRole("heading", { name: t.onPage(2) })).toBeVisible();
    const link = map.getByRole("link");
    await expect(link).toHaveText([/^4\. odlomak: Zaklju/]);
    // One hash per picked file goes out, never the file.
    expect(asked).toEqual([createHash("sha256").update(OTHER).digest("hex"), HASH]);
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/reprodukcija\\?.*odlomak=${P3}`));
    expect(new URL(page.url()).searchParams.get("predano")).toBe(String(revision));
  });

  for (const width of [1440, 820, 390]) for (const theme of ["light", "dark"] as const) {
    test(`${role}: readable at ${width} px, ${theme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 1000 });
      await open(page);
      await page.goto(url);
      await setTheme(page, theme);
      const map = section(page);
      await map.getByLabel(t.pick).setInputFiles(file(SUBMITTED));
      await expect(map.getByRole("link")).toHaveCount(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await axe(page, info, `karta-datoteke-${role}-${width}-${theme}`);
      if (process.env.SNIMKE) await map.screenshot({ path: `${process.env.SNIMKE}/${role}-${width}-${theme}.png` });
    });
  }
}
