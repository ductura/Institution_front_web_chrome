// RIT-1 (D-334, PRODUCT §5 rule 5): the student sees the figures the teacher sees about how the work came about: speed,
// pauses and rhythm, while the work is written (window "Što se bilježi") and after it is submitted ("Uz predaju").
// The server is the VIZ "puno" scenario; the sessions and the rhythm are answered here. Everything is invented.
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import type { Locator } from "@playwright/test";
import { FIKSNI_DATUM, T1, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { overviewText } from "./fixtures/work-overview";

const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 2, items: [
    { from: "2026-10-20T16:00:00.000Z", to: "2026-10-20T16:40:00.000Z" },
    { from: "2026-10-20T18:00:00.000Z", to: "2026-10-20T18:30:00.000Z" },
  ] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, listed: [], smallerCount: 0 },
  gaps: { evidenceKind: "observed", items: [] },
  recordState: "complete",
};
const DETAILS = {
  summary: SUMMARY, activeEditingMinutes: 70, keyEvents: [],
  sessionWords: SUMMARY.sessions.items.map((span, i) => ({ ...span, wordsAdded: [400, 300][i], wordsDeleted: 5 })),
};
const BURSTS = [{ id: "00000000-0000-4000-8000-000000000b01", gapsMs: [210, 180, 340], recordedAt: "2026-10-20T18:10:00.000Z" }];

async function student(page: Page, rhythmOn: boolean, details: object = DETAILS) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/process-summary")) return route.fulfill({ json: SUMMARY });
    if (path.endsWith("/process-summary/details")) return route.fulfill({ json: details });
    if (path.endsWith("/input-rhythm/setting")) return route.fulfill({ json: { enabled: rhythmOn, changedBy: null, changedAt: null } });
    if (path.endsWith("/input-rhythm") && req.method() === "GET") return route.fulfill({ json: { bursts: rhythmOn ? BURSTS : [] } });
    const result = server.answer("student", req.method(), path);
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

/** The window "Što se bilježi", asked for as the tool row does. */
async function openRecorded(page: Page) {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("ductura:editor-help", { detail: "recorded", cancelable: true })));
  return page.getByRole("dialog", { name: "Što se bilježi", exact: true });
}

async function openSubmitted(page: Page) {
  await page.goto(`/aplikacija/student/radni-prostor/${T3}`);
  await page.locator("#mast").getByRole("button", { name: "Ductura, izbornik" }).click();
  await page.getByRole("button", { name: /^Uz predaju/ }).click();
  return page.getByRole("dialog", { name: "Uz predaju" });
}

/** The figures of the n-th session, opened by its column with the keyboard, with the ones behind "Više o sesiji". */
async function choose(window: Locator, n: number) {
  const figures = window.getByRole("region", { name: "Kako je rad nastao" });
  await figures.getByRole("button", { name: new RegExp(`^Sesija ${n} od 2,`) }).press("Enter");
  await expect(figures.getByRole("heading", { name: `Sesija ${n} od 2` })).toBeVisible();
  await figures.getByText("Više o sesiji", { exact: true }).press("Enter");
  return figures;
}

for (const width of [390, 1280]) {
  test(`the submitted work shows its student the pause, the rhythm and the raw gaps (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await student(page, true);
    const window = await openSubmitted(page);
    const figures = await choose(window, 2);
    await expect(figures.getByText("Brzina: 10 riječi/min")).toBeVisible();
    await expect(figures.getByText("Pauza prije sesije: 1 h 20 min")).toBeVisible();
    await expect(figures.getByText("Ritam tipkanja: 1 niz, srednji razmak među tipkama 210 ms")).toBeVisible();
    await expect(window.getByRole("heading", { name: "Ritam unosa" })).toBeVisible();
    await expect(window.getByText("Ritam se čuva uz rad i briše zajedno s njim.")).toBeVisible();
    expect(await window.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "nothing wider than the window").toBe(true);
    await settle(page);
    await axe(page, info, `iste-brojke-predano-${width}`);
  });

  test(`the window about recording shows the same figures while the work is written (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await student(page, true);
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    const window = await openRecorded(page);
    await expect((await choose(window, 2)).getByText("Pauza prije sesije: 1 h 20 min")).toBeVisible();
    await expect(window.getByRole("heading", { name: "Ritam unosa" })).toBeVisible();
    expect(await window.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "nothing wider than the window").toBe(true);
    // D-338: the student does not delete the rhythm; the text says where to ask for one's data to be deleted.
    await expect(window.getByRole("button", { name: /ritam/i })).toHaveCount(0);
    await expect(window.getByTestId("rhythm-kept")).toContainText("u referadi svog fakulteta");
    await settle(page);
    await axe(page, info, `iste-brojke-pisanje-${width}`);
  });
}

test("with the rhythm switched off the student sees neither speed, pauses nor rhythm, as the teacher", async ({ page }) => {
  await student(page, false);
  const window = await openSubmitted(page);
  const figures = await choose(window, 2);
  await expect(figures.getByText("300 riječi dodano", { exact: true })).toBeVisible();
  await expect(figures.getByText("riječi/min")).toHaveCount(0);
  await expect(figures.getByText("Brzina")).toHaveCount(0);
  await expect(figures.getByText("Pauza prije sesije")).toHaveCount(0);
  await expect(figures.getByText("Ritam tipkanja")).toHaveCount(0);
});

// PRODUCT §5 rule 5: the chapters, the places to talk about and the versions sent stand for the student as for the teacher.
for (const width of [390, 1280]) {
  test(`the submitted work shows its student where the text came from and what to talk about (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const span = (day: number, minutes: number) => ({ from: `2026-10-${day}T16:00:00.000Z`, to: `2026-10-${day}T16:${minutes}:00.000Z` });
    const items = [span(12, 40), span(13, 55), span(15, 25), span(16, 50), span(18, 35), span(20, 30)];
    const put = (i: number) => ({ from: items[i]!.to, to: items[i]!.to });
    const summary = { ...SUMMARY, sessions: { ...SUMMARY.sessions, count: 6, items }, pastes: { ...SUMMARY.pastes, smallerCount: 2, listed: [{ at: put(3), characters: 640, origin: "not_observed" }] } };
    await student(page, true, { summary, activeEditingMinutes: 210, keyEvents: [{ kind: "import", at: put(2) }], sessionWords: items.map((s, i) => ({ ...s, wordsAdded: [310, 420, 180, 390, 240, 90][i], wordsDeleted: [0, 25, 5, 40, 60, 12][i] })) });
    await page.route("**/api/v1/process-summary", (r) => r.fulfill({ json: summary }));
    const { document: text, segments } = overviewText();
    await page.route("**/api/v1/works/*/origin-segments*", (r) => r.fulfill({ json: { revision: 22, segments, lektaEdits: [] } }));
    await page.route("**/api/v1/works/*/versions/22", (r) => r.fulfill({ json: { revision: 22, document: canonicalizeJcs(text) } }));
    await page.route("**/api/v1/student/assignments/*/submission-notes", (r) => r.fulfill({ json: { notes: [{ id: "6b1c2d3e-4f50-4a61-8b72-9c83d4e5f601", text: "U uvodu su bilješke s predavanja.", createdAt: "2026-10-20T17:15:00.000Z" }] } }));
    const window = await openSubmitted(page);
    // The editor's own style of buttons must not press the columns flat: the tallest fills the chart, the others are shorter.
    const shown = window.getByRole("group", { name: "Sesije pisanja" }).getByRole("button");
    await expect(shown.first()).toHaveAccessibleName(/310 riječi/);
    const heights = await shown.evaluateAll((columns) => columns.map((c) => c.querySelector("i")!.parentElement!.getBoundingClientRect().height));
    expect(Math.max(...heights)).toBeGreaterThan(100);
    expect(Math.min(...heights)).toBeLessThan(60);
    const origin = window.getByRole("region", { name: "Odakle je tekst" });
    await expect(origin.getByRole("link")).toHaveCount(6);
    await expect(origin.getByRole("link").first()).toHaveAttribute("href", /iz=submitted&odlomak=/);
    const talk = window.getByRole("region", { name: "Za razgovor" });
    await expect(talk.getByRole("listitem")).toHaveText(["Uvezena datotekaSesija 3, 15. 10.", "Zalijepljeno 640 znakovaSesija 4, 16. 10.", /U uvodu su bilješke s predavanja/]);
    await expect(talk.getByText("Umetaka kraćih od 200 znakova: 2, bez popisa.")).toBeVisible();
    expect(await window.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "nothing wider than the window").toBe(true);
    // Tall enough for the picture to hold the three parts at once.
    await page.setViewportSize({ width, height: 1900 });
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await window.getByRole("region", { name: "Kako je rad nastao" }).evaluate((el) => el.scrollIntoView({ block: "start" }));
      await settle(page);
      await page.screenshot({ path: info.outputPath(`student-${width}-${theme}.png`) });
      await axe(page, info, `student-odakle-${width}-${theme}`);
    }
  });
}

// VR-2c (Ductus#2104): the words of a restored version were written earlier, so the session has no speed.
for (const width of [360, 1280]) {
  test(`a session with a restored version says so and has no speed (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await student(page, true, { ...DETAILS, sessionRestores: SUMMARY.sessions.items.map((span, i) => ({ ...span, restored: i === 1 })) });
    const window = await openSubmitted(page);
    const figures = await choose(window, 2);
    await expect(figures.getByText("Uključuje vraćenu raniju verziju, zato brzina nije izračunata.")).toBeVisible();
    await expect(figures.getByText("Brzina: –", { exact: true })).toBeVisible();
    await expect(figures.getByRole("listitem").filter({ hasText: "Vraćena verzija, ulazi u dodane riječi" })).toBeVisible();
    await choose(window, 1);
    await expect(figures.getByText("Brzina: 10 riječi/min")).toBeVisible();
    await expect(figures.getByText("Uključuje vraćenu raniju verziju, zato brzina nije izračunata.")).toHaveCount(0);
    await choose(window, 2);
    await expect(figures.getByText("Uključuje vraćenu raniju verziju, zato brzina nije izračunata.")).toBeVisible();
    expect(await window.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "nothing wider than the window").toBe(true);
    await settle(page);
    await axe(page, info, `iste-brojke-vracanje-${width}`);
  });
}
