// KONZ-PRIKAZ-WEB: the operator console's log of actions (ops.action-log.get) over a fake institution server; invented data only.
// Main flow: the page lists the entries newest first, the person, kind and subject filters narrow them, a new period asks the server again.
// States: a refusal (403) shows no entry, a failure offers a retry; no counter or standing per person; axe finds nothing serious.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";

const ME = { roles: ["network_engineer"], displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } };
const SHELL = ["/api/v1/notifications", "/api/v1/notifications/questionnaires", "/api/v1/notifications/mentorship-opened", "/api/v1/notifications/muted-kinds", "/api/v1/profile/interface-locale"];
const PAGE = "/aplikacija/operater/dnevnik-konzole";
const entry = (seq: number, over: Record<string, unknown> = {}) => ({
  seq, at: "2026-12-10T10:00:00.000Z", actorKind: "account", actorId: null, actorRole: "operator", actorName: { givenName: "Ana", familyName: "Testić" },
  systemJob: null, action: "log_read", subjectKind: "none", subjectId: null, requestId: null, sessionId: null, deviceLabel: null, ...over,
});
const LOG = {
  entries: [
    entry(1, { action: "job_failed", actorKind: "system", actorRole: null, actorName: null, systemJob: "backup" }),
    entry(3, { action: "deadline_changed", subjectKind: "course" }),
    entry(2, { action: "grade_given", subjectKind: "work", actorName: { givenName: "Đuro", familyName: "Izmišljenić" } }),
  ],
  next: null,
};

async function fakeServer(page: Page, answer: () => { status: number; json: unknown }) {
  const queries: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: ME });
    if (SHELL.some((path) => url.pathname.endsWith(path))) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (url.pathname.endsWith("/api/v1/ops/action-log")) { queries.push(url.search); return route.fulfill(answer()); }
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return queries;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

test("KONZ-PRIKAZ-WEB: the operator reads the console log, filters it by person, kind and subject and changes the period", async ({ page }) => {
  const queries = await fakeServer(page, () => ({ status: 200, json: LOG }));
  await page.goto(PAGE);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dnevnik radnji konzole");
  const table = page.getByRole("table", { name: "Radnje u sustavu" });
  await expect(table.getByRole("row")).toHaveCount(4);
  await expect(table.getByRole("row").nth(1)).toContainText("Rok promijenjen");
  await expect(table.getByRole("row").nth(3)).toContainText("Sustav (sigurnosna kopija)");
  expect(await serious(page)).toEqual([]);

  await page.getByLabel("Osoba", { exact: true }).fill("duro izmis");
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("row").nth(1)).toContainText("Ocjena upisana");
  await page.getByRole("button", { name: "Očisti filtre" }).click();
  await page.getByLabel("Vrsta radnje", { exact: true }).selectOption("job_failed");
  await expect(table.getByRole("row")).toHaveCount(2);
  await page.getByRole("button", { name: "Očisti filtre" }).click();
  await page.getByLabel("Na što se odnosi", { exact: true }).selectOption("course");
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("row").nth(1)).toContainText("Kolegij");

  expect(queries).toHaveLength(1);
  await page.getByLabel("Od dana").fill("2026-11-01");
  await page.getByLabel("Do dana").fill("2026-11-30");
  await page.getByRole("button", { name: "Primijeni razdoblje" }).click();
  await expect.poll(() => queries.length).toBe(2);
  expect(queries[1]).toContain("from=");
  expect(queries[1]).toContain("to=");
  expect(queries[1]).not.toBe(queries[0]);
});

test("KONZ-PRIKAZ-WEB: a refusal shows no entry and a failure offers a retry", async ({ page }) => {
  let mode: "denied" | "failed" | "ok" = "denied";
  await fakeServer(page, () => mode === "denied" ? { status: 403, json: { error: "forbidden" } } : mode === "failed" ? { status: 500, json: {} } : { status: 200, json: LOG });
  await page.goto(PAGE);
  await expect(page.getByText("Za dnevnik radnji potreban je pristup operatera ili mrežnog inženjera.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Radnje u sustavu" })).toHaveCount(0);
  mode = "failed";
  await page.reload();
  await expect(page.getByText("Dnevnik radnji trenutačno nije moguće učitati. Pokušajte ponovno.")).toBeVisible();
  mode = "ok";
  await page.getByRole("button", { name: "Pokušajte ponovno" }).click();
  await expect(page.getByRole("table", { name: "Radnje u sustavu" }).getByRole("row")).toHaveCount(4);
});
