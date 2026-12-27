// One browser and one server document, but a different local journal for each person.
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

test("device copies of the same work stay with each person across a change of session", async ({ page }) => {
  test.slow();
  const work = SCREENS.find(({ name }) => name === "student: rad")!;
  const url = `/aplikacija${work.path}`;
  const server = generatedServer("prototip");
  const first = "Ogledni tekst iz prve bilježnice.";
  const second = "Druga bilježnica sadrži drugačiji primjer.";
  let person = "a";
  let session = 1;
  const documents = new Set<string>();
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/commit")) return route.fulfill({ status: 422, json: { status: "invalid" } });
    const answer = server.answer("student", request.method(), path, request.postData());
    if (answer === "hang") return undefined;
    if (path === "/api/v1/me") return route.fulfill({ json: {
      ...JSON.parse(answer.body!), displayName: `Student ${person}`, journalScope: person.repeat(64), sessionTag: String(session).repeat(64),
    } });
    if (path === "/api/v1/evidence/open") documents.add(JSON.parse(answer.body!).documentId);
    return route.fulfill(answer);
  });

  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  const copy = /^Kopija teksta s ovog uređaja/u;
  async function replace(text: string) {
    await page.goto(url);
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await editor.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type(text);
    await page.getByRole("button", { name: "Odluči o razlici" }).click({ timeout: 20_000 });
    const take = page.getByRole("button", { name: "Uzmi verziju s poslužitelja" });
    await take.click({ timeout: 20_000 });
    await expect(take).toHaveCount(0, { timeout: 20_000 });
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await expect(editor).not.toContainText(text);
  }
  async function check(own: string, other: string) {
    await page.goto(`${url}?povijest=1`);
    const dialog = page.getByRole("dialog", { name: "Povijest rada" });
    const rows = dialog.getByRole("button", { name: copy });
    await expect(rows).toHaveCount(1, { timeout: 20_000 });
    await rows.click();
    const opened = page.getByRole("dialog", { name: copy });
    await expect(opened).toContainText(own);
    await expect(opened).not.toContainText(other);
  }

  await replace(first);
  await check(first, second);
  person = "b";
  session++;
  await replace(second);
  await check(second, first);
  person = "a";
  session++;
  await check(first, second);
  expect([...documents]).toEqual([expect.any(String)]);
});
