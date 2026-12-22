// PM2-R04 (M6.4): the teacher's "Izravne izmjene" card on the live work page. The setting is read from
// work.direct-edit.get and an edit is sent as a suggestion (ARH-E6, D-34), but the student's editor does not apply it
// by itself yet, so the card is hidden (ED-NASTAVNIK-UZIVO) until TEACHER_EDIT_WRITABLE is true, so a dead area is never shown. Every person, text and identifier is invented.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "./fixtures/test";
import type * as ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";

const documentId = "00000000-0000-4000-8000-0000000000d1";
const vectors = JSON.parse(readFileSync(
  new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8",
)) as typeof ContractVectors;
const profile = vectors.find((v) => v.route === "profile.me.get" && v.name === "teacher-without-name")!.response.body;

async function teacher(page: Page, setting: { status: number; json: unknown }) {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    switch (path) {
      case "/api/v1/me": return route.fulfill({ json: { ...profile, roles: ["teacher"] } });
      case "/api/v1/teacher/access": return route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } });
      case "/api/v1/profile/interface-locale": return route.fulfill({ json: { locale: null } });
      case `/api/v1/works/${documentId}/direct-edit`: return route.fulfill(setting);
      default: return route.fallback();
    }
  });
}

const card = (page: Page) => page.getByRole("region", { name: "Izravne izmjene" });

const settings: { name: string; setting: { status: number; json: unknown } }[] = [
  { name: "the student allowed direct edits", setting: { status: 200, json: { mode: "direct", changedAt: "2026-11-20T09:00:00.000Z", record: [] } } },
  { name: "direct edits not allowed", setting: { status: 200, json: { mode: "suggestions", changedAt: null, record: [] } } },
  { name: "an unreadable setting", setting: { status: 503, json: { error: "unavailable" } } },
];

for (const { name, setting } of settings) {
  test(`PM2-R04: ${name}: while direct edits are switched off the card is not drawn and the setting is not asked for`, async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (request) => { if (request.url().includes("/direct-edit")) asked.push(request.url()); });
    await teacher(page, setting);
    await page.goto(`/aplikacija/nastavnik/rad/${documentId}`);
    await page.waitForLoadState("networkidle");
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByText("Izravne izmjene")).toHaveCount(0);
    expect(asked).toEqual([]);
  });
}
