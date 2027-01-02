// RIT-1 (D-334, PRODUCT §5 rule 5): the student sees the figures the teacher sees about how the work came about: speed,
// pauses and rhythm, while the work is written (window "Što se bilježi") and after it is submitted ("Uz predaju").
// The server is the VIZ "puno" scenario; the sessions and the rhythm are answered here. Everything is invented.
import { createHash } from "node:crypto";
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import type { Locator } from "@playwright/test";
import { FIKSNI_DATUM, T1, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { overviewSummary, overviewText, serveOverviewReplay } from "./fixtures/work-overview";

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
  return whole(page, page.getByRole("dialog", { name: "Uz predaju" }));
}

/** 3-R11: on a phone the window opens short; one button shows the rest. */
async function whole(page: Page, window: Locator) {
  if ((page.viewportSize()?.width ?? 1280) <= 600) {
    const more = window.getByRole("button", { name: "Prikaži sve" });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(window.locator("#o-zapisu")).toBeHidden();
    await more.click();
    await expect(window.locator("#o-zapisu")).toBeVisible();
  }
  return window;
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
    await window.getByRole("heading", { name: "Ritam unosa" }).click();
    await expect(window.getByText("Ritam se čuva uz rad i briše zajedno s njim.")).toBeVisible();
    expect(await window.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "nothing wider than the window").toBe(true);
    await settle(page);
    await axe(page, info, `iste-brojke-predano-${width}`);
  });

  test(`the window about recording shows the same figures while the work is written (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await student(page, true);
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    const window = await whole(page, await openRecorded(page));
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

// PRODUCT §5 rule 5: the student's window holds what the teacher's page holds, from the same record.
for (const width of [390, 1440]) {
  test(`the submitted work shows its student everything the teacher sees about it (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const { summary, details } = await overviewSummary();
    await student(page, true, details);
    await page.route("**/api/v1/process-summary", (r) => r.fulfill({ json: summary }));
    await serveOverviewReplay(page);
    const { document: text, segments } = overviewText();
    const body = canonicalizeJcs(text);
    await page.route("**/api/v1/live/*", (r) => r.fulfill({ contentType: "application/json", body, headers: { etag: `"${createHash("sha256").update(body).digest("hex")}"` } }));
    await page.route("**/api/v1/works/*/origin-segments*", (r) => r.fulfill({ json: { revision: 22, segments, lektaEdits: [] } }));
    await page.route("**/api/v1/works/*/versions/22", (r) => r.fulfill({ json: { revision: 22, document: body } }));
    await page.route("**/api/v1/student/assignments/*/submission-notes", (r) => r.fulfill({ json: { notes: [{ id: "6b1c2d3e-4f50-4a61-8b72-9c83d4e5f601", text: "U uvodu su bilješke s predavanja.", createdAt: "2026-11-26T09:15:00.000Z" }] } }));
    const window = await openSubmitted(page);
    await expect(window.getByRole("list", { name: "Pokazatelji rada" }).getByRole("listitem")).toHaveText([
      "2.030riječi, traži se 1.500 do 3.000",
      "12 h 45 minpisanja, 11 sesija",
      "12 od 14izvora s popisa navedeno",
      "Bez odstupanjaoblik rada, Lekta",
      "Cjelovitzapis pisanja",
    ]);
    // What each figure means stands once, behind "Što brojke znače".
    await window.getByText("Što brojke znače", { exact: true }).click();
    await expect(window.locator("[data-meaning]")).toHaveText([
      "Broje se riječi u tijelu rada. Broj ne pokazuje kvalitetu teksta.",
      "Minute uređivanja izvan zabilježenih praznina broje se jednom, bez stanki duljih od pet minuta. Taj zbroj ne mjeri trud ni vrijeme razmišljanja.",
      "Broje se različiti izvori s popisa navedeni u editoru. Broj ne pokazuje jesu li prikladni.",
      "Broje se odstupanja u obliku rada. Lekta ovdje ne ocjenjuje sadržaj.",
      "Praznine označavaju dijelove zapisa koji nedostaju. Ni cjelovit zapis ne pokazuje tko je pisao.",
    ]);
    // The editor's own style of buttons must not press the columns flat: the tallest fills the chart, the others are shorter.
    const shown = window.getByRole("group", { name: "Sesije pisanja" }).getByRole("button");
    await expect(shown.nth(3)).toHaveAccessibleName(/^Sesija 4 od 11, .*Upisano 261, Izmijenjeno 30, Zalijepljeno 90, Obrisano 52$/);
    const heights = await shown.evaluateAll((columns) => columns.map((c) => c.querySelector("i")!.parentElement!.getBoundingClientRect().height));
    expect(Math.max(...heights)).toBeGreaterThan(100);
    expect(Math.min(...heights)).toBeLessThan(60);
    const origin = window.getByRole("region", { name: "Odakle je tekst" });
    const originLinks = origin.getByRole("link");
    for (const link of await originLinks.all()) await expect(link).toHaveAttribute("href", /\/reprodukcija\?iz=submitted&odlomak=[^?]+$/);
    await expect(origin.getByRole("list").first().getByRole("link").first()).toBeVisible();
    // The places of the record stand as on the teacher's page: by session, each row with its kind.
    const places = window.getByRole("region", { name: "Važna mjesta" });
    await expect(places.getByRole("listitem")).toHaveText([
      "UvozUvezena datotekaPotraži sesiju →",
      "LijepljenjeZalijepljeno 1170 znakovaPrikaži mjesto u radu →",
      "PomoćnikTekst iz AI pomoćnikaPotraži sesiju →",
      "LijepljenjeZalijepljeno 900 znakovaPotraži sesiju →",
      /U uvodu su bilješke s predavanja/]);
    await expect(places.getByRole("heading", { level: 3 })).toHaveText(["Sesija 324. 10.", "Sesija 42. 11.", "Sesija 69. 11.", "Sesija 922. 11.", "26. 11."]);
    await expect(window.getByRole("region", { name: "O zapisu" }).getByText("Što zapis ne vidi i ne pokazuje")).toBeVisible();
    // The record's own rows, the same three the teacher reads.
    for (const row of ["Cjelovitost", "Prvi i posljednji događaj", "Napomene studenta"]) await expect(window.getByRole("region", { name: "O zapisu" }).getByText(row, { exact: true })).toBeVisible();
    // The rhythm is one line until it is asked for.
    await expect(window.getByText("Razmaci pri tipkanju, zapis bez ocjene.")).toBeVisible();
    await expect(window.getByText("Ritam se čuva uz rad i briše zajedno s njim.")).toBeHidden();
    expect(await window.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "nothing wider than the window").toBe(true);
    // The picture holds the figures from the first to the last, with the window's own space above them.
    await page.setViewportSize({ width, height: width === 390 ? 2700 : 1500 });
    await window.getByRole("list", { name: "Pokazatelji rada" }).evaluate((list) => {
      list.scrollIntoView({ block: "start" });
      for (let el = list.parentElement; el !== null; el = el.parentElement) if (el.scrollTop > 0) { el.scrollTop -= 48; break; }
    });
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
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

// R-53: a claim leads its student to that place of their own replay; a claim without a place is not a link.
for (const width of [390, 1440]) {
  test(`the student opens the replay at the place a claim names (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const { summary, details } = await overviewSummary();
    await student(page, true, details);
    await page.route("**/api/v1/process-summary", (r) => r.fulfill({ json: summary }));
    await serveOverviewReplay(page);
    const { document: text, segments } = overviewText();
    const body = canonicalizeJcs(text);
    await page.route("**/api/v1/live/*", (r) => r.fulfill({ contentType: "application/json", body, headers: { etag: `"${createHash("sha256").update(body).digest("hex")}"` } }));
    await page.route("**/api/v1/works/*/origin-segments*", (r) => r.fulfill({ json: { revision: 22, segments, lektaEdits: [] } }));
    await page.route("**/api/v1/works/*/versions/22", (r) => r.fulfill({ json: { revision: 22, document: body } }));
    const window = await openSubmitted(page);
    const record = window.getByRole("region", { name: "O zapisu" });
    const first = record.getByRole("link", { name: /^Potraži prvu sesiju/ });
    await expect(first).toHaveAttribute("href", /\/reprodukcija\?iz=submitted&mjesto=[^?&]+$/);
    await expect(record.getByRole("link", { name: /^Potraži zadnju sesiju/ })).toHaveAttribute("href", /iz=submitted&mjesto=/);
    // The window lists no gaps, and a note of the student has no place in the text: neither is a link.
    for (const row of ["Cjelovitost", "Napomene studenta"]) await expect(record.getByText(row, { exact: true }).locator("..").locator("a")).toHaveCount(0);
    // A figure at the top leads to the part of this window that explains it.
    await window.getByRole("list", { name: "Pokazatelji rada" }).getByRole("link", { name: "2.030" }).click();
    await expect(window.locator("#kako-je-nastao")).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`/radni-prostor/${T3}$`));
    await setTheme(page, "dark");
    await record.scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: info.outputPath(`student-veze-zapis-${width}.png`) });
    await window.getByRole("region", { name: "Odakle je tekst" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`student-veze-tekst-${width}.png`) });
    await axe(page, info, `student-veze-${width}`);
    const paste = window.getByRole("region", { name: "Važna mjesta" }).getByRole("link", { name: /Prikaži mjesto u radu/ });
    const target = await paste.getAttribute("href");
    expect(target).toMatch(/\/reprodukcija\?iz=submitted&promjena=\d+$/);
    await paste.click();
    await expect(page).toHaveURL(new RegExp(`${target!.replace("?", "\\?")}$`));
    await expect(page.getByRole("slider").first()).toBeVisible();
  });
}
