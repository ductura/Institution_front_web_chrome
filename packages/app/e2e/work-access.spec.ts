// NF-A-TRAG-PRISTUPA-WEB: /ustanova/trag-pristupa over a fake institution server (page.route), signed in as the fake
// AAI@EduHr account of each role. The administrator sees who opened which work and when, filters by work, person and
// period and pages; every other role is turned away before any read. Invented people and works only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const ANA = "0b6d7a9e-3c1f-4c2a-9d5e-1a2b3c4d5e01";
const IVO = "0b6d7a9e-3c1f-4c2a-9d5e-1a2b3c4d5e02";
const COURSE = { id: "5f0c2d1e-8a7b-4c6d-9e0f-112233445566", name: "Ogledni kolegij iz metodologije", academicYear: "2026/2027" };
const START = Date.parse("2026-12-10T09:00:00.000Z");

/** Sixty openings, newest first; every seventh is an anonymous peer review. */
const ENTRIES = Array.from({ length: 60 }, (_, i) => {
  const peer = i % 7 === 6;
  const ana = i % 2 === 0;
  return {
    id: `9a1b2c3d-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    at: new Date(START - i * 37 * 60_000).toISOString(),
    readerRole: peer ? "peer_reviewer" : ana ? "teacher" : "mentor",
    surface: ["live_view", "replay", "submitted_text"][i % 3],
    reader: peer ? null : { id: ana ? ANA : IVO, name: ana ? { givenName: "Ana", familyName: "Ogledna" } : { givenName: "Ivo", familyName: "Primjerić" } },
    work: i % 3 === 0
      ? { documentId: "demo-rad-seminar-2", assignmentTitle: "Seminarski rad o oglednom gradu", owner: { givenName: "Marta", familyName: "Testić" } }
      : { documentId: "demo-rad-esej-1", assignmentTitle: "Esej o oglednom pokusu", owner: null },
    course: COURSE,
  };
});

const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");

/** The trail as the contract answers it: filters, 50 rows a page, an unknown work or person 404. */
async function server(page: Page, role: string, fail?: { status: number; code: string }) {
  const reads: URLSearchParams[] = [];
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/work-access*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    reads.push(query);
    if (fail !== undefined) return route.fulfill({ status: fail.status, json: { error: fail.code, code: fail.code, messageKey: `errors.${fail.code}`, status: fail.status } });
    const work = query.get("documentId");
    const person = query.get("personId");
    if ((work !== null && !ENTRIES.some((e) => e.work.documentId === work)) || (person !== null && person !== ANA && person !== IVO)) {
      return route.fulfill({ status: 404, json: { error: "not_found", code: "not_found", messageKey: "errors.not_found", status: 404 } });
    }
    const since = query.get("since");
    const until = query.get("until");
    const n = Number(query.get("page") ?? "1");
    const matching = ENTRIES.filter((e) => (work === null || e.work.documentId === work) && (person === null || e.reader?.id === person)
      && (since === null || e.at >= since) && (until === null || e.at < until));
    return route.fulfill({ json: { entries: matching.slice((n - 1) * 50, n * 50), page: n, pageSize: 50, nextPage: matching.length > n * 50 ? n + 1 : null } });
  });
  return reads;
}

test("the administrator reads the trail, pages, filters by person, work and period, with no axe findings", async ({ page }) => {
  const reads = await server(page, "institution_admin");
  await page.goto("/aplikacija/ustanova/trag-pristupa");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trag pristupa");
  const table = page.getByRole("table", { name: "Otvaranja radova, najnovija prva" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(51);
  await expect(table.getByText("Recenzent (identitet se ne prikazuje)").first()).toBeVisible();
  await expect(page.getByText(/\d\s?%|ukupno/i)).toHaveCount(0);
  expect(await serious(page)).toEqual([]);

  await page.getByRole("button", { name: "Sljedeća stranica" }).click();
  await expect(table.getByRole("row")).toHaveCount(11);
  await expect(page.getByRole("button", { name: "Sljedeća stranica" })).toBeDisabled();
  expect(reads.at(-1)?.get("page")).toBe("2");

  await table.getByRole("row").filter({ hasText: "Ivo Primjerić" }).first().getByRole("button", { name: "Samo ova osoba" }).click();
  await expect(page.getByLabel("Identifikator osobe")).toHaveValue(IVO);
  expect(Object.fromEntries(reads.at(-1)!)).toEqual({ personId: IVO });
  await expect(table.getByRole("row").filter({ hasText: "Ana Ogledna" })).toHaveCount(0);

  await table.getByRole("row").nth(1).getByRole("button", { name: "Samo ovaj rad" }).click();
  expect(reads.at(-1)?.get("documentId")).toMatch(/^demo-rad-/);

  await page.getByLabel("Od dana").fill("1. 1. 2026.");
  await page.getByLabel("Do dana (uključivo)").fill("2. 1. 2026.");
  await page.getByRole("button", { name: "Prikaži trag" }).click();
  await expect(page.getByText("Nema otvaranja za odabrane filtre")).toBeVisible();
  expect(reads.at(-1)?.get("since")).toBe("2025-12-31T23:00:00.000Z");
  expect(reads.at(-1)?.get("until")).toBe("2026-01-02T23:00:00.000Z");

  await page.getByRole("button", { name: "Poništi filtre" }).click();
  await expect(table.getByRole("row")).toHaveCount(51);
  expect(Object.fromEntries(reads.at(-1)!)).toEqual({});
});

test("a work of another institution reads as not found, never as an empty trail", async ({ page }) => {
  await server(page, "institution_admin");
  await page.goto("/aplikacija/ustanova/trag-pristupa");
  await page.getByLabel("Oznaka rada").fill("rad-druge-ustanove");
  await page.getByRole("button", { name: "Prikaži trag" }).click();
  await expect(page.getByText("Taj rad ili ta osoba ne postoji u vašoj ustanovi.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(await serious(page)).toEqual([]);
});

test("503 says the trail cannot be read and offers a new read", async ({ page }) => {
  await server(page, "institution_admin", { status: 503, code: "unavailable" });
  await page.goto("/aplikacija/ustanova/trag-pristupa");
  await expect(page.getByText("Trag pristupa trenutačno nije moguće učitati")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pokušaj ponovno" })).toBeVisible();
});

test("a 403 from the server is shown plainly, with no new read", async ({ page }) => {
  await server(page, "institution_admin", { status: 403, code: "forbidden" });
  await page.goto("/aplikacija/ustanova/trag-pristupa");
  await expect(page.getByText("Trag pristupa vidi samo administrator ustanove.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Pokušaj ponovno" })).toHaveCount(0);
});

for (const role of ["teacher", "student"]) {
  test(`${role} is turned away and nothing is read`, async ({ page }) => {
    const reads = await server(page, role);
    await page.goto("/aplikacija/ustanova/trag-pristupa");
    await expect(page.getByRole("table")).toHaveCount(0);
    expect(reads).toEqual([]);
  });
}
