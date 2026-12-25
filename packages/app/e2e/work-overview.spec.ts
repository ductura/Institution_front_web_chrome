// NASTANAK-PREGLED (Daniel 24. 12. 2026.): "Kako je rad nastao" as one picture, the same for the teacher ("Sažetak procesa")
// and the student. The kinds come from the real record, read and verified on the page. Everything is invented.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { V4_DOCUMENT_ID } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme, settle } from "./a11y/check";
import { ASSIGNMENT_ID, serveReplay } from "./fixtures/replay-annotations";
import { expect, test, type Page } from "./fixtures/test";
import { overviewReplay, overviewText } from "./fixtures/work-overview";

const VECTORS = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as { route: string; name: string; response: { body: Record<string, unknown> } }[];
const vector = (route: string, name: string) => VECTORS.find((v) => v.route === route && v.name === name)!.response.body;
const COMPOSED = vector("work.origin-composition-second.get", "composed");

async function open(page: Page) {
  const { fixture, plans } = await overviewReplay();
  const { path, sessions } = await serveReplay(page, "teacher", fixture);
  const spans = sessions.map((s) => ({ from: s.startedAt, to: s.endedAt }));
  const put = (i: number) => ({ from: spans[i]!.to, to: spans[i]!.to });
  const summary = {
    summaryFormat: "ductus-process-summary-v1",
    sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: spans.length, items: spans },
    pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [3, 8].map((i) => ({ at: put(i), characters: 900, origin: "not_observed" })) },
    gaps: { evidenceKind: "observed", items: [] }, recordState: "complete",
  };
  await page.route("**/api/v1/process-summary", (r) => r.fulfill({ json: summary }));
  await page.route("**/api/v1/process-summary/details", (r) => r.fulfill({ json: {
    summary, activeEditingMinutes: plans.reduce((n, p) => n + p.minutes, 0),
    keyEvents: [{ kind: "import", at: put(2) }, { kind: "ai-transfer", at: put(5) }],
    sessionWords: spans.map((s, i) => ({ ...s, wordsAdded: plans[i]!.type + 1 + (plans[i]!.put?.[1] ?? 0) + (i > 0 ? plans[i]!.over ?? 0 : 0), wordsDeleted: i > 0 ? (plans[i]!.over ?? 0) + (plans[i]!.out ?? 0) : 0 })),
    sessionRestores: spans.map((s, i) => ({ ...s, restored: i === 9 })),
  } }));
  await page.route("**/api/v1/works/*/origin-composition/v2", (r) => r.fulfill({ json: COMPOSED }));
  const { document: text, segments } = overviewText();
  const body = canonicalizeJcs(text);
  await page.route("**/api/v1/live/*", (r) => r.fulfill({ contentType: "application/json", body, headers: { etag: `"${createHash("sha256").update(body).digest("hex")}"` } }));
  await page.route("**/api/v1/works/*/origin-segments*", (r) => r.fulfill({ json: { revision: 22, segments, lektaEdits: [] } }));
  await page.route("**/api/v1/works/*/versions/22", (r) => r.fulfill({ json: { revision: 22, document: body } }));
  await page.route("**/api/v1/institution/assignments/*", (r) => r.fulfill({ json: { ...vector("institution.assignment.get", "current"), assignmentId: r.request().url().split("/").at(-1), wordMin: 1500, wordMax: 2500 } }));
  await page.route("**/submission-notes", (r) => r.fulfill({ json: { notes: [{ id: "6b1c2d3e-4f50-4a61-8b72-9c83d4e5f601", text: "U uvodu su bilješke s predavanja.", createdAt: "2026-11-26T09:15:00.000Z" }] } }));
  // The work of the approved sample.
  await page.route("**/api/v1/teacher/works/*", async (r) => { if (/\/works\/[^/]+$/.test(r.request().url())) return r.fulfill({ json: { ...vector("teacher.work.get", "middle-work"), documentId: V4_DOCUMENT_ID, assignmentId: ASSIGNMENT_ID, studentName: "Student Ogledni", prevDocumentId: null, nextDocumentId: null } }); return r.fallback(); });
  await page.route("**/api/v1/teacher/courses", (r) => r.fulfill({ json: { courses: [{ id: "00000000-0000-4000-8000-0000000000c1", name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{ id: ASSIGNMENT_ID, title: "Lokalni mediji i izborna kampanja", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-11-30T22:59:00.000Z", currentVersion: 1, enrolledStudents: 1 }] }] } }));
  await page.goto(path.replace(/reprodukcija$/, "sazetak"));
  const region = page.getByRole("region", { name: "Kako je rad nastao" });
  await expect(region.getByText("Upisano", { exact: true })).toBeVisible();
  return region;
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`every session is one column in the replay's kinds, and a chosen one gives its figures (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const region = await open(page);
    const columns = region.getByRole("group", { name: "Sesije pisanja" }).getByRole("button");
    await expect(columns).toHaveCount(11);
    // Every column stands whole inside the chart, the last one too.
    expect(await region.getByRole("group", { name: "Sesije pisanja" }).evaluate((group) => group.scrollWidth - group.clientWidth)).toBe(0);
    const edges = await columns.last().evaluate((column) => [...column.querySelectorAll("i")].map((i) => i.getBoundingClientRect().right - column.getBoundingClientRect().right));
    expect(Math.max(...edges)).toBeLessThanOrEqual(0);
    await expect(columns.nth(3)).toHaveAccessibleName(/^Sesija 4 od 11, Zalijepljeno 2\. 11\., 1 h 45 min, Upisano 261, Izmijenjeno 30, Zalijepljeno 90, Obrisano 52$/);
    await expect(columns.nth(2)).toHaveAccessibleName(/Uvezeno 24\. 10\..*Drugi unos 110/);
    await expect(columns.nth(5)).toHaveAccessibleName(/, AI pomoćnik 9\. 11\.,/);
    await expect(columns.nth(7)).toHaveAccessibleName(/Prihvaćen prijedlog 1/);
    await expect(columns.nth(9)).toHaveAccessibleName(/, Vraćena verzija 24\. 11\.,/);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await settle(page);
      await region.screenshot({ path: info.outputPath(`pregled-${width}-${theme}.png`) });
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: info.outputPath(`zaslon-${width}-${theme}.png`) });
      await page.screenshot({ path: info.outputPath(`stranica-${width}-${theme}.png`), fullPage: true });
      await axe(page, info, `pregled-${width}-${theme}`);
    }
    await columns.nth(3).focus();
    await page.keyboard.press("Enter");
    await expect(columns.nth(3)).toHaveAttribute("aria-pressed", "true");
    await expect(region.getByRole("heading", { name: "Sesija 4 od 11" })).toBeVisible();
    await expect(region.locator('[data-kind="paste"]').filter({ hasText: "+" })).toHaveText("Zalijepljeno+90");
    await expect(region.getByRole("link", { name: "Pokreni ovu sesiju" })).toHaveAttribute("href", /reprodukcija\?iz=summary&sesija=2026-11-02T18%3A00%3A00\.000Z$/);
    // A chosen session names only the kinds it has; the rest of its figures stand behind one line.
    await expect(region.getByText("+0")).toHaveCount(0);
    await expect(region.getByRole("listitem").filter({ hasText: "Vraćena verzija" })).toHaveCount(0);
    await settle(page);
    await region.screenshot({ path: info.outputPath(`pregled-${width}-odabrana.png`) });
    await region.getByText("Više o sesiji", { exact: true }).click();
    await expect(region.getByText(/^Pauza prije sesije|^Zalijepljeno: 2\. 11\. 2026\./).first()).toBeVisible();
    await axe(page, info, `pregled-${width}-odabrana`);
    const origin = page.getByRole("region", { name: "Odakle je tekst" });
    await expect(origin.getByRole("link")).toHaveCount(6);
    await expect(origin.getByRole("link", { name: /^2\. Teorijski okvir 485 riječi, Zalijepljeno u 1 odlomku$/ })).toHaveAttribute("href", /iz=summary&odlomak=44444444-/);
    const talk = page.getByRole("region", { name: "Za razgovor" });
    await expect(talk.getByRole("listitem")).toHaveText(["Uvezena datotekaSesija 3, 24. 10.", "Zalijepljeno 900 znakovaSesija 4, 2. 11.", "Tekst iz AI pomoćnikaSesija 6, 9. 11.", "Zalijepljeno 900 znakovaSesija 9, 22. 11.", /U uvodu su bilješke s predavanja\.”26\. 11\.$/]);
    await expect(page.getByRole("list", { name: "Pokazatelji rada" }).getByRole("listitem")).toHaveText([/^2\.030riječi, traži se 1\.500 do 2\.500$/, /^12 h 45 minpisanja, 11 sesija$/, /^12 od 14/, /oblik rada, Lekta$/, /^Cjelovit/]);
    await page.getByText("Svi podaci", { exact: true }).click();
    await page.getByText("Udio rada", { exact: true }).first().click();
    await expect(page.getByText("Umetnuto iz pomoćnika, 20", { exact: false })).toBeVisible();
    await axe(page, info, `pregled-${width}-udio`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}
