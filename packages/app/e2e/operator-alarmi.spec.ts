// NF-O-ALARMI-WEB: the operator's "Alarmi i incidenti" over a fake server (page.route); invented data only.
// Main flow: from "Stanje sustava" to the page, acknowledge an alarm, open an incident, add a note.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = me({ roles: [], operator: true, displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const ALARM = "00000000-0000-4000-8000-000000000001";
const INCIDENT = "10000000-0000-4000-8000-000000000001";
const OPERATOR = "20000000-0000-4000-8000-000000000001";
const SHELL = ["/api/v1/notifications", "/api/v1/notifications/questionnaires", "/api/v1/notifications/mentorship-opened", "/api/v1/notifications/muted-kinds", "/api/v1/profile/interface-locale"];

const alarm = (over: Record<string, unknown> = {}) => ({
  alarmId: ALARM, kind: "ready_queue", category: "operational", firstRaisedAt: "2026-12-12T08:00:00.000Z", lastRaisedAt: "2026-12-12T09:00:00.000Z",
  raiseCount: 3, resolvedAt: null, acknowledgedAt: null, acknowledgedBy: null, ...over,
});
const incident = (over: Record<string, unknown> = {}) => ({
  incidentId: INCIDENT, institutionId: null, alarmId: ALARM, state: "investigating", publicMessage: "Radimo na otklanjanju smetnje.",
  openedAt: "2026-12-12T09:10:00.000Z", updatedAt: "2026-12-12T09:10:00.000Z", resolvedAt: null, ...over,
});

/** The fake server keeps the state, so a write is seen by the next read; it records every write's body. */
async function fakeServer(page: Page) {
  const state = { alarms: [alarm()] as unknown[], incidents: [] as unknown[], journal: [] as unknown[] };
  const writes: { path: string; body: unknown }[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
    if (path === "/me") return route.fulfill({ json: ME });
    if (SHELL.some((p) => path === p)) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (request.method() === "GET" && path === "/ops/alarms") return route.fulfill({ json: { alarms: state.alarms, truncated: false } });
    if (request.method() === "GET" && path === "/ops/incidents") return route.fulfill({ json: { incidents: state.incidents, journal: state.journal, truncated: false } });
    if (request.method() === "POST" && path.startsWith("/ops/")) {
      const body = request.postDataJSON() as Record<string, unknown>;
      writes.push({ path, body });
      const at = "2026-12-12T09:30:00.000Z";
      if (path === "/ops/alarms/acknowledgments") {
        state.alarms = [alarm({ acknowledgedAt: at, acknowledgedBy: OPERATOR })];
        return route.fulfill({ json: { alarmId: ALARM, acknowledgedAt: at, acknowledgedBy: OPERATOR, changed: true } });
      }
      const opened = path === "/ops/incidents";
      const next = incident({ state: body.state, publicMessage: body.publicMessage, updatedAt: at });
      state.incidents = [next];
      state.journal = [{ entryId: `30000000-0000-4000-8000-00000000000${writes.length}`, kind: opened ? "incident_opened" : "incident_updated", alarmId: ALARM, incidentId: INCIDENT, state: body.state, note: body.note, publicMessage: body.publicMessage, operatorId: OPERATOR, at }, ...state.journal];
      return route.fulfill({ json: next });
    }
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return writes;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

for (const width of [390, 1280]) {
  test(`NF-O-ALARMI-WEB: from the state of the system, acknowledge, open an incident, add a note (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes = await fakeServer(page);
    await page.goto("/aplikacija/operater/stanje-sustava");
    await page.getByRole("link", { name: "Alarmi i incidenti", exact: true }).first().click();
    await expect(page).toHaveURL(/\/aplikacija\/operater\/alarmi$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alarmi i incidenti");
    const open = page.getByRole("list", { name: "Otvoreni alarmi" });
    await expect(open.getByRole("listitem")).toHaveCount(1);
    await expect(open).toContainText("Red poslova nije spreman");
    expect(await serious(page)).toEqual([]);

    await page.getByRole("button", { name: "Potvrdi alarm" }).click();
    expect(writes).toHaveLength(0);
    await page.getByRole("dialog").getByRole("button", { name: "Zabilježi potvrdu" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Alarm je potvrđen." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Potvrdi alarm" })).toHaveCount(0);
    expect(writes[0]).toEqual({ path: "/ops/alarms/acknowledgments", body: { alarmId: ALARM } });

    await page.getByRole("button", { name: "Otvori incident" }).click();
    const form = page.locator("[data-e2=alarm-form]");
    await form.getByRole("button", { name: "Otvori incident" }).click();
    await expect(page.getByText("Upišite bilješku.")).toBeVisible();
    expect(writes).toHaveLength(1);
    await page.getByLabel("Bilješka (vidi je samo operater)").fill("Ogledna bilješka operatera");
    await page.getByLabel("Poruka ustanovama (nije obavezna)").fill("Radimo na otklanjanju smetnje.");
    expect(await serious(page)).toEqual([]);
    await form.getByRole("button", { name: "Otvori incident" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Incident je otvoren." })).toBeVisible();
    expect(writes[1]).toEqual({ path: "/ops/incidents", body: { institutionId: null, alarmId: ALARM, state: "investigating", note: "Ogledna bilješka operatera", publicMessage: "Radimo na otklanjanju smetnje.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } });

    const incidents = page.getByRole("list", { name: "Incidenti" });
    await expect(incidents).toContainText("Radimo na otklanjanju smetnje.");
    await page.getByRole("button", { name: "Dodaj bilješku ili promijeni stanje" }).click();
    await page.getByLabel("Stanje incidenta").selectOption("resolved");
    await page.getByLabel("Bilješka (vidi je samo operater)").fill("Smetnja je otklonjena");
    await page.getByRole("button", { name: "Zapiši bilješku" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Bilješka je zapisana na poslužitelju." })).toBeVisible();
    expect(writes[2]?.path).toBe("/ops/incidents/updates");
    await expect(incidents.getByRole("listitem").first()).toContainText("Smetnja je otklonjena");
    expect(await serious(page)).toEqual([]);
  });
}
