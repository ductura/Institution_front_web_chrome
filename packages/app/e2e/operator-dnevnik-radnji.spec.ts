// NF-O-DNEVNIK-WEB: the operator's log of actions (ops.action-log.get) over a fake institution server; invented data only.
// Main flow: the page lists the entries, the filters by institution and action narrow them, a new period asks the server again.
// States: loading never hides an error, a refusal (403) shows no entry, a failure offers a retry; axe finds nothing serious.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";
import { expectSpacedPager } from "./fixtures/pager";

const ME = me({ roles: [], operator: true, displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const SHELL = ["/api/v1/notifications", "/api/v1/notifications/questionnaires", "/api/v1/notifications/mentorship-opened", "/api/v1/notifications/muted-kinds", "/api/v1/profile/interface-locale"];
const INST_A = "11111111-1111-4111-8111-111111111111";
const INST_B = "22222222-2222-4222-8222-222222222222";
const entry = (seq: number, over: Record<string, unknown> = {}) => ({
  seq, at: "2026-12-10T10:00:00.000Z", actorKind: "account", actorId: null, actorRole: "operator", actorName: { givenName: "Ana", familyName: "Testić" },
  systemJob: null, action: "log_read", subjectKind: "none", subjectId: null, requestId: null, sessionId: null, deviceLabel: null, ...over,
});
const LOG = {
  entries: [
    entry(3, { action: "deadline_changed", subjectKind: "institution", subjectId: INST_A }),
    entry(2, { action: "grade_given", subjectKind: "institution", subjectId: INST_B }),
    entry(1, { action: "job_failed", actorKind: "system", actorRole: null, actorName: null, systemJob: "backup" }),
  ],
  next: null,
};

async function fakeServer(page: Page, answer: (url: URL) => { status: number; json: unknown }) {
  const queries: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: ME });
    if (SHELL.some((path) => url.pathname.endsWith(path))) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (url.pathname.endsWith("/api/v1/ops/action-log")) { queries.push(url.search); return route.fulfill(answer(url)); }
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return queries;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

test("NF-O-DNEVNIK-WEB: the operator reads the log, filters it by institution and action and changes the period", async ({ page }) => {
  const queries = await fakeServer(page, () => ({ status: 200, json: LOG }));
  await page.goto("/aplikacija/operater/dnevnik-operatera");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dnevnik radnji operatera");
  const table = page.getByRole("table", { name: "Zapisi radnji" });
  await expect(table.getByRole("row")).toHaveCount(4);
  await expect(table.getByRole("row").nth(1)).toContainText("Rok promijenjen");
  expect(await serious(page)).toEqual([]);

  await page.getByLabel("Ustanova", { exact: true }).selectOption(INST_B);
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("row").nth(1)).toContainText("Ocjena upisana");
  await page.getByRole("button", { name: "Poništi filtre" }).click();
  await page.getByLabel("Radnja", { exact: true }).selectOption("job_failed");
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("row").nth(1)).toContainText("Sustav: sigurnosna kopija");

  expect(queries).toHaveLength(1);
  await page.getByLabel("Od dana").fill("2026-11-01");
  await page.getByLabel("Do dana (uključivo)").fill("2026-11-30");
  await page.getByRole("button", { name: "Prikaži razdoblje" }).click();
  await expect.poll(() => queries.length).toBe(2);
  expect(queries[1]).toContain("from=2026-10-31T23%3A00%3A00.000Z");
  expect(queries[1]).toContain("to=2026-11-30T22%3A59%3A59.999Z");
});

test("NF-O-DNEVNIK-WEB: an end day before the start is refused on the page and nothing is sent", async ({ page }) => {
  const queries = await fakeServer(page, () => ({ status: 200, json: LOG }));
  await page.goto("/aplikacija/operater/dnevnik-operatera");
  await expect(page.getByRole("table", { name: "Zapisi radnji" })).toBeVisible();
  await page.getByLabel("Od dana").fill("2026-12-10");
  await page.getByLabel("Do dana (uključivo)").fill("2026-12-01");
  await expect(page.getByText("Završni dan ne smije biti prije početnog.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prikaži razdoblje" })).toBeDisabled();
  expect(queries).toHaveLength(1);
});

test("NF-O-DNEVNIK-WEB: the pages of a long log are spaced from their buttons", async ({ page }) => {
  await fakeServer(page, () => ({ status: 200, json: { entries: Array.from({ length: 60 }, (_, n) => entry(60 - n)), next: null } }));
  await page.goto("/aplikacija/operater/dnevnik-operatera");
  await expect(page.getByText("Stranica 1 od 3")).toBeVisible();
  await expectSpacedPager(page, "Stranice dnevnika");
});

test("NF-O-DNEVNIK-WEB: empty, refused and failed answers are each shown as what they are", async ({ page }) => {
  let mode: "empty" | "denied" | "failed" = "empty";
  await fakeServer(page, () => mode === "empty" ? { status: 200, json: { entries: [], next: null } } : mode === "denied" ? { status: 403, json: { error: "forbidden" } } : { status: 500, json: {} });
  await page.goto("/aplikacija/operater/dnevnik-operatera");
  await expect(page.getByText("U odabranom razdoblju nema zapisanih radnji.")).toBeVisible();
  expect(await serious(page)).toEqual([]);
  mode = "denied";
  await page.reload();
  await expect(page.getByText("Za pregled dnevnika potreban je pristup operatera.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Zapisi radnji" })).toHaveCount(0);
  mode = "failed";
  await page.reload();
  await expect(page.getByText("Dnevnik trenutačno nije moguće učitati. Pokušajte ponovno.")).toBeVisible();
  await expect(page.getByText("U odabranom razdoblju nema zapisanih radnji.")).toHaveCount(0);
  mode = "empty";
  await page.getByRole("button", { name: "Pokušajte ponovno" }).click();
  await expect(page.getByText("U odabranom razdoblju nema zapisanih radnji.")).toBeVisible();
});
