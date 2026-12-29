// NF-O-USTANOVE-WEB: the operator's "Ustanove" over a fake server (page.route); invented data only.
// Main flow: from the pilot's measures to the page, enter a new institution through the wizard, see it in the list.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";
import { settle } from "./a11y/check";

const ME = me({ roles: [], operator: true, displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const SHELL = ["/api/v1/notifications", "/api/v1/notifications/questionnaires", "/api/v1/notifications/mentorship-opened", "/api/v1/notifications/muted-kinds", "/api/v1/profile/interface-locale"];

/** The fake server keeps the state, so a write is seen by the next read; it records every write's body. */
async function fakeServer(page: Page) {
  const state = { institutions: [] as Record<string, unknown>[], events: [] as unknown[] };
  const writes: { method: string; path: string; body: Record<string, unknown> }[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
    if (path === "/me") return route.fulfill({ json: ME });
    if (SHELL.some((p) => path === p)) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (request.method() === "GET" && path === "/ops/institutions") return route.fulfill({ json: { institutions: state.institutions, events: state.events, truncated: false } });
    if (path.startsWith("/ops/institutions") && request.method() !== "GET") {
      const body = request.postDataJSON() as Record<string, unknown>;
      writes.push({ method: request.method(), path, body });
      const at = "2026-12-12T09:30:00.000Z";
      if (path === "/ops/institutions") {
        state.institutions = [{ slug: body.slug, displayName: body.displayName, aaiHomeOrg: body.aaiHomeOrg, studentSeats: body.studentSeats, teacherSeats: body.teacherSeats, networkEngineerSeats: body.networkEngineerSeats, institutionAdminSeats: body.institutionAdminSeats, administrators: 0, branded: false, createdAt: at }];
        return route.fulfill({ json: { slug: body.slug, created: true, createdAt: at } });
      }
      if (path.endsWith("/administrators")) {
        state.institutions = [{ ...state.institutions[0]!, administrators: 1 }];
        return route.fulfill({ json: { slug: body.slug ?? "nova-ustanova", userId: "00000000-0000-4000-8000-000000000001", appointed: true, appointedAt: at } });
      }
      state.institutions = [{ ...state.institutions[0]!, branded: true }];
      return route.fulfill({ json: { shortLabel: body.shortLabel, universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: at } });
    }
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return writes;
}
const serious = async (page: Page) => {
  await settle(page);
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");
};

for (const width of [390, 1280]) {
  test(`NF-O-USTANOVE-WEB: from the pilot's measures, a new institution through the wizard (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes = await fakeServer(page);
    await page.goto("/aplikacija/operater/mjerila-pilota");
    await page.getByRole("link", { name: "Ustanove", exact: true }).first().click();
    await expect(page).toHaveURL(/\/aplikacija\/operater\/ustanove$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ustanove");
    await expect(page.getByText("Još nema nijedne ustanove. Unesite prvu.")).toBeVisible();
    expect(await serious(page)).toEqual([]);

    await page.getByRole("button", { name: "Nova ustanova" }).click();
    await page.getByLabel("Oznaka ustanove").fill("nova-ustanova");
    await page.getByLabel("Naziv ustanove").fill("Nova ustanova");
    await page.getByLabel("Matična ustanova u AAI@EduHr").fill("nova.example.hr");
    await page.getByRole("button", { name: "Dalje" }).click();
    await page.getByLabel("Mjesta za studente").fill("120");
    await page.getByRole("button", { name: "Dalje" }).click();
    await page.getByLabel(/Jedinstveni identifikator administratora/).fill("admin-1@nova.example.hr");
    await page.getByRole("button", { name: "Dalje" }).click();
    await page.getByLabel("Kratka oznaka znaka").fill("NOV");
    await page.getByRole("button", { name: "Dalje" }).click();
    expect(await serious(page)).toEqual([]);
    await page.getByRole("button", { name: "Unesi ustanovu" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Ustanova je uvedena." })).toBeVisible();
    expect(writes.map((w) => `${w.method} ${w.path}`)).toEqual(["POST /ops/institutions", "POST /ops/institutions/nova-ustanova/administrators", "PUT /ops/institutions/nova-ustanova/branding"]);
    expect(writes[0]!.body).toMatchObject({ slug: "nova-ustanova", displayName: "Nova ustanova", aaiHomeOrg: "nova.example.hr", studentSeats: 120 });
    const row = page.locator("[data-e2='institution'][data-slug='nova-ustanova']");
    await expect(row).toContainText("Uvedena");
    expect(await serious(page)).toEqual([]);
  });
}
