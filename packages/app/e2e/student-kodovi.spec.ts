// STE-KOD-2: the code hierarchy in a real browser. A code is dragged onto a code, the menu "Nadređeni kod" is used
// from the keyboard at 390 px, both stand after a reload, and a refusal of the server is shown to the student.
// The fake keeps the codebook between requests; the client checks each request and answer against the contract.
// Invented names and ids.
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const MATERIAL = "a0000000-0000-4000-8000-0000000000aa";
const idOf = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
type Code = { id: string; name: string; description: string; order: number; parentId: string | null };

async function open(page: Page, refuse?: { status: number; code: string }) {
  const codes: Code[] = ["Motivacija", "Prepreke"].map((name, i) => ({ id: idOf(i + 1), name, description: "", order: i + 1, parentId: null }));
  const sent: unknown[] = [];
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 404, json: { code: "not_found" } }));
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.route(`**/api/v1/student/qual/materials/${MATERIAL}`, (route) => route.fulfill({
    json: { id: MATERIAL, title: "Ogledni intervju", kind: "interview", text: "Prvi sintetični redak.", createdOn: "2026-04-01", segmentCount: 0, locked: false },
  }));
  await page.route(`**/api/v1/student/qual/materials/${MATERIAL}/segments`, (route) => route.fulfill({ json: { segments: [] } }));
  await page.route("**/api/v1/student/qual/codes", (route) => route.fulfill({ json: { codes } }));
  await page.route("**/api/v1/student/qual/codes/*", (route) => {
    const body = route.request().postDataJSON() as { parentId?: string | null };
    sent.push(body);
    if (refuse) return route.fulfill({ status: refuse.status, json: { code: refuse.code } });
    const one = codes.find((c) => route.request().url().endsWith(c.id))!;
    if (body.parentId !== undefined) one.parentId = body.parentId;
    return route.fulfill({ json: one });
  });
  await page.goto(`/aplikacija/student/kodiranje?gradivo=${MATERIAL}`);
  return sent;
}

const radio = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(name) });
const row = (page: Page, name: string) => page.getByRole("listitem").filter({ has: radio(page, name) }).last();
const parentMenu = (page: Page, name: string) => page.getByRole("combobox", { name: `Nadređeni kod za: ${name}` });
const stored = "Hijerarhija je spremljena na poslužitelju.";

test("a code dragged onto a code stays under it after a reload", async ({ page }) => {
  const sent = await open(page);
  await row(page, "Prepreke").dragTo(row(page, "Motivacija"));
  await expect(page.getByRole("status").filter({ hasText: stored })).toBeVisible();
  expect(sent).toEqual([{ parentId: idOf(1) }]);
  await page.reload();
  await radio(page, "Prepreke").check({ force: true });
  await expect(parentMenu(page, "Prepreke")).toHaveValue(idOf(1));
});

test.describe("at 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu puts a code under a code from the keyboard, and it stays after a reload", async ({ page }) => {
    const sent = await open(page);
    const fold = page.getByRole("button", { name: /^Šifrarnik/ });
    await fold.press("Enter");
    await radio(page, "Prepreke").press("Space");
    await parentMenu(page, "Prepreke").press("m");
    await expect(page.getByRole("status").filter({ hasText: stored })).toBeVisible();
    expect(sent).toEqual([{ parentId: idOf(1) }]);
    await page.reload();
    await fold.press("Enter");
    await radio(page, "Prepreke").press("Space");
    await expect(parentMenu(page, "Prepreke")).toHaveValue(idOf(1));
  });
});

for (const [status, code, said] of [
  [409, "conflict", "Kod nije spremljen na poslužitelju jer se šifrarnik u međuvremenu promijenio"],
  [422, "invalid_input", "Nadređeni kod nije spremljen na poslužitelju."],
] as const) {
  test(`a ${status} on the parent is shown and the code stays where it was`, async ({ page }) => {
    await open(page, { status, code });
    await row(page, "Prepreke").dragTo(row(page, "Motivacija"));
    await expect(page.getByRole("alert").filter({ hasText: said })).toBeVisible();
    await radio(page, "Prepreke").check({ force: true });
    await expect(parentMenu(page, "Prepreke")).toHaveValue("");
  });
}
