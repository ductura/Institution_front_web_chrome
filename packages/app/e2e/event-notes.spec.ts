// The student's explanations beside the items of "Za razgovor" (Ductus#2083): the teacher reads them, on screen and on the one
// printed sheet; the student writes them in their own window. Everything is invented.
import { createHash } from "node:crypto";

import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { gapIds, keyEventIds, pasteIds } from "../../../src/client/event-id";
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { manyChapters, manyPlans, overviewSummary, overviewText, serveOverviewReplay } from "./fixtures/work-overview";
import { openOverview } from "./fixtures/work-overview-page";
import { FIKSNI_DATUM, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

type Row = { explanationId: string; eventId: string; context: string; text: string | null; supersedes: string | null; createdAt: string };
const row = (n: number, eventId: string, context: string, text: string | null, supersedes: number | null = null): Row => ({ explanationId: uuid(n), eventId, context, text, supersedes: supersedes === null ? null : uuid(supersedes), createdAt: "2026-11-27T09:15:00.000Z" });
const uuid = (n: number) => `6a5b4c3d-2e1f-4a0b-9c8d-${String(n).padStart(12, "0")}`;
const LONG = "Odlomak sam prvo napisao u bilježnici tijekom predavanja, zatim prepisao u bilješke na mobitelu i na kraju zalijepio u rad. ".repeat(5).trim();

async function names(plans?: Parameters<typeof overviewSummary>[0]) {
  const { summary, details } = await overviewSummary(plans);
  return { pastes: pasteIds(summary.pastes.listed), keys: keyEventIds(details.keyEvents as Parameters<typeof keyEventIds>[0]), gaps: gapIds(summary.gaps.items) };
}
/** Holds the trail as the server does: a first explanation once, a later one only after the newest. */
async function serve(page: Page, rows: Row[], disputes: object[] = []) {
  await page.route("**/api/v1/works/*/event-disputes", (r) => r.fulfill({ json: { disputes } }));
  await page.route("**/api/v1/works/*/event-explanations", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { explanations: rows } });
    const body = r.request().postDataJSON() as Pick<Row, "eventId" | "context" | "text" | "supersedes">;
    const own = rows.filter((x) => x.eventId === body.eventId);
    if ((own.at(-1)?.explanationId ?? null) !== body.supersedes) return r.fulfill({ status: 409, json: { error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409, requestId: uuid(999) } });
    const added = { ...body, explanationId: uuid(rows.length + 100), createdAt: "2026-11-28T10:00:00.000Z" };
    rows.push(added);
    return r.fulfill({ status: 201, json: { explanationId: added.explanationId, createdAt: added.createdAt } });
  });
}

for (const width of [1440, 390]) {
  test(`the teacher reads the explanations under their items (${width} px)`, async ({ page }, info) => {
    const { pastes, keys } = await names();
    await serve(page, [row(1, pastes[0]!, "dictated", "Prva verzija."), row(2, pastes[0]!, "own_notes", LONG, 1), row(3, keys[0]!, "own_earlier_text", null), row(4, "pastes/0", "other", "Upisano prije nego što su stavke imale oznaku.")]);
    await page.setViewportSize({ width, height: 900 });
    await openOverview(page);
    const talk = page.getByRole("region", { name: "Za razgovor" });
    await expect(talk.getByText("Moj raniji tekst")).toBeVisible();
    await expect(talk.getByRole("button", { name: /^(Objasni|Promijeni)/ })).toHaveCount(0);
    await expect(talk.getByText("Bez stavke na popisu: 1")).toBeVisible();
    await page.setViewportSize({ width, height: 1500 });
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await talk.scrollIntoViewIfNeeded();
      await settle(page);
      await page.screenshot({ path: info.outputPath(`nastavnik-${width}-${theme}.png`) });
      await axe(page, info, `objasnjenja-nastavnik-${width}-${theme}`);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await talk.getByRole("button", { name: "Cijelo objašnjenje" }).click();
    await talk.getByText("Ranije: 1").click();
    await expect(talk.getByText("Prva verzija.")).toBeVisible();
  });

  test(`a supplement and a dispute stand under the event they name (${width} px)`, async ({ page }, info) => {
    const { pastes } = await names(), at = "2026-11-28T09:00:00.000Z";
    await serve(page, [row(1, pastes[0]!, "own_notes", "Iz bilježnice s predavanja.")], [
      { disputeId: uuid(50), kind: "dispute", eventId: pastes[0], text: "Dio ovog teksta sam prije toga upisao rukom.", createdAt: at },
      { disputeId: uuid(51), kind: "amendment", eventId: "pastes/1", text: "Upisano dok je uz stavku stajao samo redni broj.", createdAt: at },
    ]);
    await page.setViewportSize({ width, height: 1500 });
    await openOverview(page);
    const talk = page.getByRole("region", { name: "Za razgovor" });
    await expect(talk.getByRole("listitem").filter({ hasText: "Iz bilježnice s predavanja." })).toContainText("Osporavanje opisa28. 11.Dio ovog teksta");
    await talk.getByText("Bez stavke na popisu: 1").click();
    await expect(talk.getByText("Nije zabilježeno uz koji događaj.")).toBeVisible();
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await talk.scrollIntoViewIfNeeded();
      await settle(page);
      await page.screenshot({ path: info.outputPath(`osporavanje-${width}-${theme}.png`) });
      await axe(page, info, `osporavanje-${width}-${theme}`);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test(`the student explains an item with the keyboard and it is there after a reload (${width} px)`, async ({ page }, info) => {
    const { pastes } = await names(), rows: Row[] = [row(1, pastes[1]!, "own_notes", "Iz bilježnice s predavanja.")];
    const { summary, details } = await overviewSummary();
    const server = generatedServer("puno");
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await page.route("**/api/v1/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/process-summary")) return route.fulfill({ json: summary });
      if (path.endsWith("/process-summary/details")) return route.fulfill({ json: details });
      const result = server.answer("student", route.request().method(), path);
      return result === "hang" ? undefined : route.fulfill(result);
    });
    await serveOverviewReplay(page);
    const { document: text, segments } = overviewText(), body = canonicalizeJcs(text);
    await page.route("**/api/v1/live/*", (r) => r.fulfill({ contentType: "application/json", body, headers: { etag: `"${createHash("sha256").update(body).digest("hex")}"` } }));
    await page.route("**/api/v1/works/*/origin-segments*", (r) => r.fulfill({ json: { revision: 22, segments, lektaEdits: [] } }));
    await page.route("**/api/v1/works/*/versions/22", (r) => r.fulfill({ json: { revision: 22, document: body } }));
    await serve(page, rows);
    const open = async () => {
      await page.goto(`/aplikacija/student/radni-prostor/${T3}`);
      await page.locator("#mast").getByRole("button", { name: "Ductura, izbornik" }).click();
      await page.getByRole("button", { name: /^Uz predaju/ }).click();
      return page.getByRole("dialog", { name: "Uz predaju" }).getByRole("region", { name: "Za razgovor" });
    };
    let talk = await open();
    const explain = talk.getByRole("button", { name: /^Objasni: Zalijepljeno/ });
    await explain.press("Enter");
    await expect(talk.getByRole("radio", { name: "Iz mojih bilješki" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(talk.getByRole("radio", { name: "Diktirano" })).toBeChecked();
    await page.keyboard.press("Tab");
    await page.keyboard.type("Diktirao sam na mobitelu u vlaku.");
    await page.setViewportSize({ width, height: 1500 });
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await talk.getByRole("textbox").scrollIntoViewIfNeeded();
      await settle(page);
      await page.screenshot({ path: info.outputPath(`student-${width}-${theme}.png`) });
      await axe(page, info, `objasnjenja-student-${width}-${theme}`);
    }
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(talk.getByText("Diktirao sam na mobitelu u vlaku.")).toBeVisible();
    expect(rows.at(-1)).toMatchObject({ eventId: pastes[0], context: "dictated", supersedes: null });
    talk = await open();
    await expect(talk.getByText("Diktirao sam na mobitelu u vlaku.")).toBeVisible();
  });
}

for (const [name, plans, chapters] of [["11", undefined, undefined], ["50-24", manyPlans(50, 90), manyChapters(24)]] as const) {
  test(`the summary with a long explanation at every item still prints on one sheet (${name})`, async ({ page }, info) => {
    const { pastes, keys, gaps } = await names(plans);
    await serve(page, [...pastes, ...keys, ...gaps].map((id, i) => row(i + 1, id, "own_notes", LONG)));
    await page.setViewportSize({ width: 1440, height: 900 });
    await openOverview(page, plans, chapters);
    await expect(page.getByRole("region", { name: "Za razgovor" }).getByText("Iz mojih bilješki").first()).toBeVisible();
    await expect(page.getByRole("region", { name: "Odakle je tekst" }).getByRole("listitem").first()).toBeVisible();
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, path: info.outputPath(`ispis-objasnjenja-${name}.pdf`) });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  });
}
