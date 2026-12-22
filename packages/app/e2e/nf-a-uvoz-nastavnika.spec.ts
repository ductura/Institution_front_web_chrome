// NF-A-UVOZ-NASTAVNIKA-WEB: the administrator imports teachers from a CSV list at /ustanova/uvoz-nastavnika over a fake
// institution server (page.route): preview first, nobody imported until the confirmation, then the link to the
// confirmation of the roles. axe on the page with a preview open. Invented people only.
import AxeBuilder from "@axe-core/playwright";

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const IMPORT = "5b1f2c3d-0000-4000-8000-000000000003";
const ME = me({ roles: ["institution_admin"], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } });
const CSV = "identifikator,ime,prezime\nnovi@aai-test.hr,Nina,Oglednić\npogresan,Ivo,Oglednić\n";
const SENT = "identifikator;ime;prezime\nnovi@aai-test.hr;Nina;Oglednić\npogresan;Ivo;Oglednić\n";
const row = (line: number, identifier: string, status: string, reason: string | null) => ({ line, identifier, givenName: "Ime", familyName: `Prezime${line}`, status, reason });
const PREVIEW = {
  importId: IMPORT, expiresAt: "2099-01-01T10:00:00.000Z", counts: { new: 1, alreadyImported: 0, unsuitable: 1 },
  rows: [row(2, "novi@aai-test.hr", "new", null), row(3, "pogresan", "unsuitable", "invalid_identifier")],
};

type Fake = { previews: { csv: string }[]; confirms: string[]; preview: { status: number; body: unknown } };

async function fakeServer(page: Page, fake: Fake) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/institution/admin/teacher-imports", (route) => {
    fake.previews.push(JSON.parse(route.request().postData() ?? "null"));
    return route.fulfill({ status: fake.preview.status, contentType: "application/json", body: JSON.stringify(fake.preview.body) });
  });
  await page.route(`**/api/v1/institution/admin/teacher-imports/${IMPORT}/confirm`, (route) => {
    fake.confirms.push(IMPORT);
    return route.fulfill({ json: { imported: 1, alreadyImported: 0, alreadyConfirmed: false } });
  });
}

async function openAndFill(page: Page) {
  await page.goto("/aplikacija/ustanova/uvoz-nastavnika");
  await expect(page.getByRole("heading", { level: 1, name: "Uvoz nastavnika" })).toBeVisible();
  await page.getByLabel("CSV popis nastavnika").fill(CSV);
}

test("the preview imports nobody; the confirmation does, once, and links to the roles", async ({ page }) => {
  const fake: Fake = { previews: [], confirms: [], preview: { status: 200, body: PREVIEW } };
  await fakeServer(page, fake);
  await openAndFill(page);
  expect(fake.previews).toHaveLength(0);

  await page.getByRole("button", { name: "Pregledaj popis" }).click();
  await expect(page.getByRole("table", { name: "Retci popisa nastavnika" }).getByRole("row")).toHaveCount(3);
  await expect(page.getByText("Identifikator nije valjan.")).toBeVisible();
  expect(fake.previews).toEqual([{ csv: SENT }]);
  expect(fake.confirms).toHaveLength(0);

  const violations = (await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations.filter((v) => BLOCKING.includes(v.impact ?? ""));
  expect(violations.map((v) => v.id)).toEqual([]);

  await page.getByRole("button", { name: "Potvrdi uvoz…" }).click();
  expect(fake.confirms).toHaveLength(0); // the dialog alone imports nobody
  await page.getByRole("dialog").getByRole("button", { name: "Potvrdi uvoz", exact: true }).click();
  await expect(page.getByText("Uvezeno: 1")).toBeVisible();
  expect(fake.confirms).toEqual([IMPORT]);
  await expect(page.getByRole("link", { name: "Potvrdi uloge nastavnika" })).toHaveAttribute("href", "/aplikacija/ustanova/korisnici");
});

test("a list the server refuses (422) shows why and no table", async ({ page }) => {
  const fake: Fake = { previews: [], confirms: [], preview: { status: 422, body: { error: "roster_malformed" } } };
  await fakeServer(page, fake);
  await openAndFill(page);
  await page.getByRole("button", { name: "Pregledaj popis" }).click();
  await expect(page.getByText("Popis nije u ispravnom CSV obliku.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(fake.confirms).toHaveLength(0);
});
